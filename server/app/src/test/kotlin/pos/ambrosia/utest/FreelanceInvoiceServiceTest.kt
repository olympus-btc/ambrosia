package pos.ambrosia.utest

import io.ktor.server.engine.applicationEnvironment
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.dao.id.EntityID
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.junit.After
import org.junit.Before
import pos.ambrosia.api.PaymentNotification
import pos.ambrosia.db.tables.ClientEntity
import pos.ambrosia.db.tables.InvoiceEntity
import pos.ambrosia.db.tables.InvoicePaymentsTable
import pos.ambrosia.db.tables.InvoicesTable
import pos.ambrosia.db.tables.PaymentEntity
import pos.ambrosia.db.tables.PaymentMethodEntity
import pos.ambrosia.db.tables.PaymentsTable
import pos.ambrosia.db.tables.TimeEntriesTable
import pos.ambrosia.db.tables.TimeEntryEntity
import pos.ambrosia.models.Config
import pos.ambrosia.models.CreateFreelanceInvoiceRequest
import pos.ambrosia.models.FreelanceInvoicePayoutSnapshot
import pos.ambrosia.models.PayFreelanceInvoiceRequest
import pos.ambrosia.models.RegisterManualInvoicePaymentRequest
import pos.ambrosia.models.TicketDateFormat
import pos.ambrosia.models.phoenix.IncomingPayment
import pos.ambrosia.services.ConfigService
import pos.ambrosia.services.FreelanceInvoiceService
import pos.ambrosia.services.LightningBackend
import pos.ambrosia.services.ReceivedInvoicePaymentResult
import pos.ambrosia.services.WalletRateService
import pos.ambrosia.utils.ExposedTestDb
import pos.ambrosia.utils.FakeLightningBackend
import pos.ambrosia.utils.InvalidTimeEntryException
import pos.ambrosia.utils.PhoenixServiceException
import pos.ambrosia.utils.ResourceNotFoundException
import pos.ambrosia.utils.testJwtConfig
import java.io.File
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class FreelanceInvoiceServiceTest {
    private lateinit var databaseFile: File
    private val environment = applicationEnvironment { config = testJwtConfig() }
    private val fakeLightningBackend = FakeLightningBackend("freelance-payment-hash", incomingPaymentReceivedSat = 25_000)
    private val freelanceInvoiceService = FreelanceInvoiceService(environment, fakeLightningBackend, WalletRateService())

    @Before
    fun setUp() {
        databaseFile = ExposedTestDb.connect()
    }

    @After
    fun tearDown() {
        ExposedTestDb.cleanup(databaseFile)
    }

    @Test
    fun `previews draft invoice without creating records or locking time entries`() {
        val freelanceInvoiceFixture = createFreelanceInvoiceFixture()
        val firstTimeEntryId =
            ExposedTestDb.seedTimeEntry(
                freelanceInvoiceFixture.projectId,
                freelanceInvoiceFixture.developmentTaskId,
                entryDate = "2026-08-19",
                durationMinutes = 60,
            )
        val secondTimeEntryId =
            ExposedTestDb.seedTimeEntry(
                freelanceInvoiceFixture.projectId,
                freelanceInvoiceFixture.designTaskId,
                entryDate = "2026-08-20",
                durationMinutes = 30,
            )

        val freelanceInvoicePreview =
            freelanceInvoiceService.previewDraftInvoice(
                CreateFreelanceInvoiceRequest(
                    clientId = freelanceInvoiceFixture.clientId,
                    periodStart = "2026-08-17",
                    periodEnd = "2026-08-23",
                ),
            )

        assertEquals("USD", freelanceInvoicePreview.currencyAcronym)
        assertEquals(15_000, freelanceInvoicePreview.totalCents)
        assertEquals("bank", freelanceInvoicePreview.paymentMethod)
        assertNull(freelanceInvoicePreview.lightningInvoiceDescription)
        assertEquals(2, freelanceInvoicePreview.lineItems.size)
        assertEquals(setOf(10_000, 5_000), freelanceInvoicePreview.lineItems.map { previewLineItem -> previewLineItem.amountCents }.toSet())
        assertFalse(timeEntryIsLocked(firstTimeEntryId))
        assertFalse(timeEntryIsLocked(secondTimeEntryId))
        assertEquals(0, invoiceCount())
    }

    @Test
    fun `creates draft invoice from uninvoiced billable time entries`() {
        val freelanceInvoiceFixture = createFreelanceInvoiceFixture()
        val firstTimeEntryId =
            ExposedTestDb.seedTimeEntry(
                freelanceInvoiceFixture.projectId,
                freelanceInvoiceFixture.developmentTaskId,
                entryDate = "2026-08-19",
                durationMinutes = 60,
            )
        val secondTimeEntryId =
            ExposedTestDb.seedTimeEntry(
                freelanceInvoiceFixture.projectId,
                freelanceInvoiceFixture.designTaskId,
                entryDate = "2026-08-20",
                durationMinutes = 30,
            )

        val createdFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = freelanceInvoiceFixture.clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                    ),
                )
            }

        assertEquals("generated", createdFreelanceInvoice.status)
        assertEquals("USD", createdFreelanceInvoice.currencyAcronym)
        assertEquals(15_000, createdFreelanceInvoice.totalCents)
        assertEquals("bank", createdFreelanceInvoice.paymentMethod)
        assertNull(createdFreelanceInvoice.paymentHash)
        assertNull(createdFreelanceInvoice.bolt11)
        assertEquals(2, createdFreelanceInvoice.lineItems.size)
        assertEquals(setOf(10_000, 5_000), createdFreelanceInvoice.lineItems.map { invoiceLineItem -> invoiceLineItem.amountCents }.toSet())
        assertTrue(timeEntryIsLocked(firstTimeEntryId, createdFreelanceInvoice.id))
        assertTrue(timeEntryIsLocked(secondTimeEntryId, createdFreelanceInvoice.id))
    }

    @Test
    fun `freezes the selected bank payout account in the draft invoice`() {
        val currencyId = ExposedTestDb.seedCurrency("USD")
        val payoutAccountId = ExposedTestDb.seedPayoutAccount(currencyId = currencyId)
        val clientId = ExposedTestDb.seedFreelanceClient(currencyId = currencyId, payoutAccountId = payoutAccountId)
        val projectId = ExposedTestDb.seedFreelanceProject(clientId = clientId, hourlyRateCents = 8_000)
        val taskId = ExposedTestDb.seedTask("Development")
        ExposedTestDb.seedTimeEntry(projectId, taskId, entryDate = "2026-08-19", durationMinutes = 60)

        val createdFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                    ),
                )
            }

        val rawPayoutSnapshot =
            transaction {
                InvoiceEntity.findById(UUID.fromString(createdFreelanceInvoice.id))?.payoutSnapshot
            }
        assertNotNull(rawPayoutSnapshot)
        assertTrue(rawPayoutSnapshot.contains(":"))
        assertFailsWith<SerializationException> { Json.decodeFromString<FreelanceInvoicePayoutSnapshot>(rawPayoutSnapshot) }

        val payoutSnapshot =
            Json.decodeFromString<FreelanceInvoicePayoutSnapshot>(assertNotNull(createdFreelanceInvoice.payoutSnapshot))
        assertEquals(payoutAccountId, payoutSnapshot.id)
        assertEquals("bank", payoutSnapshot.type)
        assertEquals(currencyId, payoutSnapshot.currencyId)
    }

    @Test
    fun `ignores entries outside the invoice scope`() {
        val freelanceInvoiceFixture = createFreelanceInvoiceFixture()
        ExposedTestDb.seedTimeEntry(
            freelanceInvoiceFixture.projectId,
            freelanceInvoiceFixture.developmentTaskId,
            entryDate = "2026-08-19",
            durationMinutes = 60,
        )
        ExposedTestDb.seedTimeEntry(
            freelanceInvoiceFixture.projectId,
            freelanceInvoiceFixture.developmentTaskId,
            entryDate = "2026-08-30",
            durationMinutes = 60,
        )
        ExposedTestDb.seedTimeEntry(
            freelanceInvoiceFixture.nonBillableProjectId,
            freelanceInvoiceFixture.developmentTaskId,
            entryDate = "2026-08-19",
            durationMinutes = 60,
            isBillable = false,
        )
        ExposedTestDb.seedTimeEntry(
            freelanceInvoiceFixture.otherProjectId,
            freelanceInvoiceFixture.developmentTaskId,
            entryDate = "2026-08-19",
            durationMinutes = 60,
        )

        val createdFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = freelanceInvoiceFixture.clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                    ),
                )
            }

        assertEquals(10_000, createdFreelanceInvoice.totalCents)
        assertEquals(1, createdFreelanceInvoice.lineItems.size)
    }

    @Test
    fun `does not invoice the same time entries twice`() {
        val freelanceInvoiceFixture = createFreelanceInvoiceFixture()
        ExposedTestDb.seedTimeEntry(
            freelanceInvoiceFixture.projectId,
            freelanceInvoiceFixture.developmentTaskId,
            entryDate = "2026-08-19",
            durationMinutes = 60,
        )

        runBlocking {
            freelanceInvoiceService.createDraftInvoice(
                CreateFreelanceInvoiceRequest(
                    clientId = freelanceInvoiceFixture.clientId,
                    periodStart = "2026-08-17",
                    periodEnd = "2026-08-23",
                ),
            )
        }

        assertFailsWith<InvalidTimeEntryException> {
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = freelanceInvoiceFixture.clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                    ),
                )
            }
        }
    }

    @Test
    fun `creates lightning draft invoice and stores rate metadata`() {
        val currencyId = ExposedTestDb.seedCurrency("USD")
        val clientId = ExposedTestDb.seedFreelanceClient(currencyId = currencyId, paymentMethod = "lightning")
        val projectId = ExposedTestDb.seedFreelanceProject(clientId = clientId, hourlyRateCents = 10_000)
        val taskId = ExposedTestDb.seedTask("Development")
        ExposedTestDb.seedTimeEntry(projectId, taskId, entryDate = "2026-08-19", durationMinutes = 60)

        val createdFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                        exchangeRate = 50_000.0,
                        exchangeRateCurrency = "USD",
                    ),
                )
            }
        val walletRateByPaymentHash = WalletRateService().getRatesByPaymentHashes(listOf("freelance-payment-hash"))

        assertEquals("lightning", createdFreelanceInvoice.paymentMethod)
        assertEquals("freelance-payment-hash", createdFreelanceInvoice.paymentHash)
        assertEquals("freelance-payment-hash", createdFreelanceInvoice.bolt11)
        assertEquals(50_000, walletRateByPaymentHash.getValue("freelance-payment-hash").exchangeRateAtPayment.toInt())
        assertEquals("USD", walletRateByPaymentHash.getValue("freelance-payment-hash").exchangeRateCurrency)
    }

    @Test
    fun `creates lightning invoice with the requested expiry`() {
        val clientId = seedLightningClientWithBillableTimeEntry()

        runBlocking {
            freelanceInvoiceService.createDraftInvoice(
                lightningInvoiceRequest(clientId = clientId, lightningInvoiceExpiryDays = 14),
            )
        }

        assertEquals(14 * 86_400L, fakeLightningBackend.lastCreateInvoiceRequest?.expirySeconds)
    }

    @Test
    fun `creates lightning invoice with the configured expiry when none is requested`() {
        val clientId = seedLightningClientWithBillableTimeEntry()
        ConfigService().updateConfig(
            Config(
                businessType = "freelancer",
                businessName = "Alice Freelance",
                businessAddress = null,
                businessPhone = null,
                businessEmail = null,
                businessTaxId = null,
                businessLogoUrl = null,
                lightningInvoiceExpiryDays = 30,
            ),
        )

        runBlocking {
            freelanceInvoiceService.createDraftInvoice(lightningInvoiceRequest(clientId = clientId))
        }

        assertEquals(30 * 86_400L, fakeLightningBackend.lastCreateInvoiceRequest?.expirySeconds)
    }

    @Test
    fun `creates lightning invoice with the default expiry when nothing is configured`() {
        val clientId = seedLightningClientWithBillableTimeEntry()

        runBlocking {
            freelanceInvoiceService.createDraftInvoice(lightningInvoiceRequest(clientId = clientId))
        }

        assertEquals(7 * 86_400L, fakeLightningBackend.lastCreateInvoiceRequest?.expirySeconds)
    }

    @Test
    fun `rejects lightning invoice with an unsupported expiry`() {
        val clientId = seedLightningClientWithBillableTimeEntry()

        assertFailsWith<InvalidTimeEntryException> {
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(
                    lightningInvoiceRequest(clientId = clientId, lightningInvoiceExpiryDays = 90),
                )
            }
        }
        assertNull(fakeLightningBackend.lastCreateInvoiceRequest)
    }

    @Test
    fun `describes the lightning invoice with the configured template and the saved invoice number`() {
        val clientId = seedLightningClientWithBillableTimeEntry()
        configureLightningInvoiceDescription("{{config.businessName}} {{invoice.number}} {{invoice.periodStart}}")

        val createdFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(lightningInvoiceRequest(clientId = clientId))
            }

        assertEquals(
            "Alice Freelance ${createdFreelanceInvoice.invoiceNumber} 2026-08-17",
            fakeLightningBackend.lastCreateInvoiceRequest?.description,
        )
    }

    @Test
    fun `describes the lightning invoice with the client template over the configured one`() {
        val clientId = seedLightningClientWithBillableTimeEntry()
        configureLightningInvoiceDescription("{{config.businessName}}")
        setClientLightningInvoiceDescriptionTemplate(clientId, "Design work {{invoice.total}}")

        runBlocking {
            freelanceInvoiceService.createDraftInvoice(lightningInvoiceRequest(clientId = clientId))
        }

        assertEquals("Design work 100.00 USD", fakeLightningBackend.lastCreateInvoiceRequest?.description)
    }

    @Test
    fun `describes the lightning invoice with the default template when nothing is configured`() {
        val clientId = seedLightningClientWithBillableTimeEntry()

        runBlocking {
            freelanceInvoiceService.createDraftInvoice(lightningInvoiceRequest(clientId = clientId))
        }

        assertEquals("2026-000001 (17/08/2026 - 23/08/2026)", fakeLightningBackend.lastCreateInvoiceRequest?.description)
    }

    @Test
    fun `previews the same description the lightning invoice is created with`() {
        val clientId = seedLightningClientWithBillableTimeEntry()
        val invoiceRequest = lightningInvoiceRequest(clientId = clientId)

        val freelanceInvoicePreview = freelanceInvoiceService.previewDraftInvoice(invoiceRequest)
        runBlocking { freelanceInvoiceService.createDraftInvoice(invoiceRequest) }

        assertNotNull(freelanceInvoicePreview.lightningInvoiceDescription)
        assertEquals(
            freelanceInvoicePreview.lightningInvoiceDescription,
            fakeLightningBackend.lastCreateInvoiceRequest?.description,
        )
    }

    @Test
    fun `describes the lightning invoice with the requested description over the client template`() {
        val clientId = seedLightningClientWithBillableTimeEntry()
        setClientLightningInvoiceDescriptionTemplate(clientId, "Design work")
        val invoiceRequest =
            lightningInvoiceRequest(clientId = clientId)
                .copy(lightningInvoiceDescription = " Logo redesign {{invoice.number}} ")

        runBlocking { freelanceInvoiceService.createDraftInvoice(invoiceRequest) }

        assertEquals("Logo redesign {{invoice.number}}", fakeLightningBackend.lastCreateInvoiceRequest?.description)
    }

    @Test
    fun `falls back to the template when the requested description is blank`() {
        val clientId = seedLightningClientWithBillableTimeEntry()
        setClientLightningInvoiceDescriptionTemplate(clientId, "Design work")

        runBlocking {
            freelanceInvoiceService.createDraftInvoice(
                lightningInvoiceRequest(clientId = clientId).copy(lightningInvoiceDescription = "   "),
            )
        }

        assertEquals("Design work", fakeLightningBackend.lastCreateInvoiceRequest?.description)
    }

    private fun configureLightningInvoiceDescription(descriptionTemplate: String) {
        ConfigService().updateConfig(
            Config(
                businessType = "freelancer",
                businessName = "Alice Freelance",
                businessAddress = null,
                businessPhone = null,
                businessEmail = null,
                businessTaxId = null,
                businessLogoUrl = null,
                lightningInvoiceDescriptionTemplate = descriptionTemplate,
                lightningInvoiceDescriptionDateFormat = TicketDateFormat.YEAR_MONTH_DAY,
            ),
        )
    }

    private fun setClientLightningInvoiceDescriptionTemplate(
        clientId: String,
        descriptionTemplate: String,
    ) {
        transaction {
            ClientEntity.findById(UUID.fromString(clientId))?.lightningInvoiceDescriptionTemplate = descriptionTemplate
        }
    }

    private fun seedLightningClientWithBillableTimeEntry(): String {
        val currencyId = ExposedTestDb.seedCurrency("USD")
        val clientId = ExposedTestDb.seedFreelanceClient(currencyId = currencyId, paymentMethod = "lightning")
        val projectId = ExposedTestDb.seedFreelanceProject(clientId = clientId, hourlyRateCents = 10_000)
        val taskId = ExposedTestDb.seedTask("Development")
        ExposedTestDb.seedTimeEntry(projectId, taskId, entryDate = "2026-08-19", durationMinutes = 60)
        return clientId
    }

    private fun lightningInvoiceRequest(
        clientId: String,
        lightningInvoiceExpiryDays: Int? = null,
    ): CreateFreelanceInvoiceRequest =
        CreateFreelanceInvoiceRequest(
            clientId = clientId,
            periodStart = "2026-08-17",
            periodEnd = "2026-08-23",
            exchangeRate = 50_000.0,
            exchangeRateCurrency = "USD",
            lightningInvoiceExpiryDays = lightningInvoiceExpiryDays,
        )

    @Test
    fun `registers bank invoice payment as partial then paid`() {
        ExposedTestDb.seedPaymentMethod("Bank Transfer")
        val freelanceInvoiceFixture = createFreelanceInvoiceFixture()
        ExposedTestDb.seedTimeEntry(
            freelanceInvoiceFixture.projectId,
            freelanceInvoiceFixture.developmentTaskId,
            entryDate = "2026-08-19",
            durationMinutes = 60,
        )
        val createdFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = freelanceInvoiceFixture.clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                    ),
                )
            }

        val partialFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.payFreelanceInvoice(
                    createdFreelanceInvoice.id,
                    PayFreelanceInvoiceRequest(amountCents = 5_000, transactionId = "bank-transfer-1"),
                )
            }
        val paidFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.payFreelanceInvoice(
                    createdFreelanceInvoice.id,
                    PayFreelanceInvoiceRequest(amountCents = 5_000, transactionId = "bank-transfer-2"),
                )
            }

        assertEquals("partial", partialFreelanceInvoice.status)
        assertEquals("paid", paidFreelanceInvoice.status)
        assertEquals(listOf("Bank Transfer", "Bank Transfer"), paymentMethodNamesForInvoice(createdFreelanceInvoice.id))
    }

    @Test
    fun `registers paid lightning invoice payment`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val currencyId = ExposedTestDb.seedCurrency("USD")
        val clientId = ExposedTestDb.seedFreelanceClient(currencyId = currencyId, paymentMethod = "lightning")
        val projectId = ExposedTestDb.seedFreelanceProject(clientId = clientId, hourlyRateCents = 10_000)
        val taskId = ExposedTestDb.seedTask("Development")
        ExposedTestDb.seedTimeEntry(projectId, taskId, entryDate = "2026-08-19", durationMinutes = 60)
        val createdFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                        exchangeRate = 50_000.0,
                        exchangeRateCurrency = "USD",
                    ),
                )
            }

        val paidFreelanceInvoice =
            runBlocking {
                freelanceInvoiceService.payFreelanceInvoice(createdFreelanceInvoice.id, PayFreelanceInvoiceRequest())
            }

        assertEquals("paid", paidFreelanceInvoice.status)
        assertEquals(listOf("BTC"), paymentMethodNamesForInvoice(createdFreelanceInvoice.id))
    }

    @Test
    fun `rejects unpaid lightning invoice payment`() {
        val unpaidLightningBackend = FakeLightningBackend("unpaid-freelance-payment-hash", incomingPaymentIsPaid = false)
        val unpaidFreelanceInvoiceService = FreelanceInvoiceService(environment, unpaidLightningBackend, WalletRateService())
        val currencyId = ExposedTestDb.seedCurrency("USD")
        val clientId = ExposedTestDb.seedFreelanceClient(currencyId = currencyId, paymentMethod = "lightning")
        val projectId = ExposedTestDb.seedFreelanceProject(clientId = clientId, hourlyRateCents = 10_000)
        val taskId = ExposedTestDb.seedTask("Development")
        ExposedTestDb.seedTimeEntry(projectId, taskId, entryDate = "2026-08-19", durationMinutes = 60)
        val createdFreelanceInvoice =
            runBlocking {
                unpaidFreelanceInvoiceService.createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                        exchangeRate = 50_000.0,
                        exchangeRateCurrency = "USD",
                    ),
                )
            }

        assertFailsWith<InvalidTimeEntryException> {
            runBlocking {
                unpaidFreelanceInvoiceService.payFreelanceInvoice(createdFreelanceInvoice.id, PayFreelanceInvoiceRequest())
            }
        }
    }

    @Test
    fun `registers a manual payment with the chosen method for a bank invoice`() {
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val invoiceId = createInvoice(paymentMethod = "bank")

        val paidInvoice =
            runBlocking {
                freelanceInvoiceService.registerManualPayment(
                    invoiceId,
                    RegisterManualInvoicePaymentRequest(cashMethodId, transactionId = "  receipt-7  "),
                )
            }

        val invoicePayment = paidInvoice.payments.single()
        assertEquals("paid", paidInvoice.status)
        assertEquals("Cash", invoicePayment.paymentMethodName)
        assertEquals("receipt-7", invoicePayment.transactionId)
        assertTrue(invoicePayment.canBeUndone)
        assertEquals(listOf("Cash"), paymentMethodNamesForInvoice(invoiceId))
    }

    @Test
    fun `marks invoices as paid when their total is not exact in floating point`() {
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")

        listOf(29, 57, 113, 116).forEach { totalCents ->
            val invoiceId = createInvoice(paymentMethod = "bank", hourlyRateCents = totalCents)
            val paidInvoice =
                runBlocking {
                    freelanceInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))
                }

            assertEquals(totalCents, paidInvoice.totalCents)
            assertEquals("paid", paidInvoice.status)
        }
    }

    @Test
    fun `registers a manual payment for a lightning invoice the node has not received`() {
        val bankTransferMethodId = ExposedTestDb.seedPaymentMethod("Bank Transfer")
        val unpaidInvoiceService = invoiceServiceWith(FakeLightningBackend("unpaid-hash", incomingPaymentIsPaid = false))
        val invoiceId = createInvoice(paymentMethod = "lightning", invoiceService = unpaidInvoiceService)

        val paidInvoice =
            runBlocking {
                unpaidInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(bankTransferMethodId))
            }

        val invoicePayment = paidInvoice.payments.single()
        assertEquals("paid", paidInvoice.status)
        assertEquals("Bank Transfer", invoicePayment.paymentMethodName)
        assertNull(invoicePayment.transactionId)
        assertTrue(invoicePayment.canBeUndone)
        assertNull(transaction { PaymentEntity.all().single().paymentHash })
    }

    @Test
    fun `records the real lightning payment when the node already received it`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val invoiceId = createInvoice(paymentMethod = "lightning")

        val paidInvoice =
            runBlocking {
                freelanceInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))
            }

        val invoicePayment = paidInvoice.payments.single()
        assertEquals("BTC", invoicePayment.paymentMethodName)
        assertFalse(invoicePayment.canBeUndone)
        transaction {
            val recordedPayment = PaymentEntity.all().single()
            assertEquals("freelance-payment-hash", recordedPayment.paymentHash)
            assertEquals(25_000, recordedPayment.satoshiAmount)
        }
        assertFailsWith<InvalidTimeEntryException> { runBlocking { freelanceInvoiceService.undoManualPayment(invoiceId) } }
        assertEquals("paid", freelanceInvoiceService.getFreelanceInvoiceById(invoiceId)?.status)
    }

    @Test
    fun `registers a manual payment when the lightning node fails`() {
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val failingInvoiceService =
            invoiceServiceWith(lightningBackendWithLookup { throw PhoenixServiceException("Node is down") })
        val invoiceId = createInvoice(paymentMethod = "lightning", invoiceService = failingInvoiceService)

        val paidInvoice =
            runBlocking {
                failingInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))
            }

        assertEquals("paid", paidInvoice.status)
        assertEquals("Cash", paidInvoice.payments.single().paymentMethodName)
    }

    @Test
    fun `registers a manual payment when the lightning node does not answer`() =
        runTest {
            val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
            val silentInvoiceService = invoiceServiceWith(lightningBackendWithLookup { awaitCancellation() })
            val invoiceId = createInvoice(paymentMethod = "lightning", invoiceService = silentInvoiceService)

            val paidInvoice =
                silentInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))

            assertEquals("paid", paidInvoice.status)
        }

    @Test
    fun `rejects a manual payment for a paid invoice or an unknown method`() {
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val invoiceId = createInvoice(paymentMethod = "bank")

        assertFailsWith<ResourceNotFoundException> {
            runBlocking {
                freelanceInvoiceService.registerManualPayment(
                    invoiceId,
                    RegisterManualInvoicePaymentRequest(UUID.randomUUID().toString()),
                )
            }
        }
        runBlocking {
            freelanceInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))
        }
        assertFailsWith<InvalidTimeEntryException> {
            runBlocking {
                freelanceInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))
            }
        }
        assertEquals(listOf("Cash"), paymentMethodNamesForInvoice(invoiceId))
    }

    @Test
    fun `undoes a manual payment and lets the invoice be paid again`() {
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val invoiceId = createInvoice(paymentMethod = "bank")
        assertFailsWith<InvalidTimeEntryException> { runBlocking { freelanceInvoiceService.undoManualPayment(invoiceId) } }
        runBlocking {
            freelanceInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))
        }

        val unpaidInvoice = runBlocking { freelanceInvoiceService.undoManualPayment(invoiceId) }

        assertEquals("generated", unpaidInvoice.status)
        assertTrue(unpaidInvoice.payments.isEmpty())
        assertEquals(0, transaction { PaymentEntity.all().count() })
        assertTrue(transaction { TimeEntryEntity.all().all { timeEntry -> timeEntry.isLocked } })

        val paidAgainInvoice =
            runBlocking {
                freelanceInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))
            }
        assertEquals("paid", paidAgainInvoice.status)
    }

    @Test
    fun `registers the lightning payment of an invoice when the node notifies it`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val invoiceId = createInvoice(paymentMethod = "lightning")

        val receivedPayment = assertRegistered(registerReceivedPayment(freelanceInvoiceService, "freelance-payment-hash"))

        assertFalse(receivedPayment.wasPaidTwice)
        assertEquals(invoiceId, receivedPayment.freelanceInvoice.id)
        assertEquals("paid", receivedPayment.freelanceInvoice.status)
        val invoicePayment = receivedPayment.freelanceInvoice.payments.single()
        assertEquals("BTC", invoicePayment.paymentMethodName)
        assertEquals(10_000, invoicePayment.amountCents)
        assertFalse(invoicePayment.canBeUndone)
    }

    @Test
    fun `stores the lightning fee and the date in the configured time zone`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        ConfigService().updateConfig(
            Config(
                businessName = "Studio",
                businessAddress = null,
                businessPhone = null,
                businessEmail = null,
                businessTaxId = null,
                businessLogoUrl = null,
                timezone = "Pacific/Kiritimati",
            ),
        )
        val invoiceService =
            invoiceServiceWith(
                lightningBackendWithLookup {
                    FakeLightningBackend("lookup-hash").getIncomingPayment("lookup-hash").copy(fees = 3_000)
                },
            )
        createInvoice(paymentMethod = "lightning", invoiceService = invoiceService)
        val configuredZoneId = ZoneId.of("Pacific/Kiritimati")
        val dateBeforePayment = LocalDateTime.now(configuredZoneId)

        registerReceivedPayment(invoiceService, "lookup-hash")

        val recordedPayment = transaction { PaymentEntity.all().single() }
        assertEquals(3, recordedPayment.lightningFeeSat)
        assertFalse(LocalDateTime.parse(recordedPayment.date).isBefore(dateBeforePayment))
    }

    @Test
    fun `stores the date the node received the payment`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val receivedAt = Instant.parse("2026-08-25T18:30:00Z")
        val invoiceService =
            invoiceServiceWith(
                lightningBackendWithLookup {
                    FakeLightningBackend("lookup-hash").getIncomingPayment("lookup-hash").copy(completedAt = receivedAt.toEpochMilli())
                },
            )
        createInvoice(paymentMethod = "lightning", invoiceService = invoiceService)

        val receivedPayment = assertRegistered(registerReceivedPayment(invoiceService, "lookup-hash"))

        val expectedDate = LocalDateTime.ofInstant(receivedAt, ConfigService().getConfiguredZoneId())
        assertEquals(
            expectedDate.toString(),
            receivedPayment.freelanceInvoice.payments
                .single()
                .paidAt,
        )
    }

    @Test
    fun `registers a notified payment only once`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        createInvoice(paymentMethod = "lightning")

        val firstPayment = assertRegistered(registerReceivedPayment(freelanceInvoiceService, "freelance-payment-hash"))
        val repeatedPayment = assertRegistered(registerReceivedPayment(freelanceInvoiceService, "freelance-payment-hash"))

        assertEquals(firstPayment, repeatedPayment)
        assertEquals(1, transaction { PaymentEntity.all().count() })
    }

    @Test
    fun `registers a single payment when the same payment is notified concurrently`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        createInvoice(paymentMethod = "lightning")

        val receivedPayments =
            runBlocking(Dispatchers.IO) {
                List(8) {
                    async {
                        invoiceServiceWith(fakeLightningBackend)
                            .registerReceivedLightningPayment(receivedPaymentNotification("freelance-payment-hash"))
                    }
                }.awaitAll()
            }

        assertTrue(receivedPayments.none { receivedPayment -> assertRegistered(receivedPayment).wasPaidTwice })
        assertEquals(1, transaction { PaymentEntity.all().count() })
    }

    @Test
    fun `does not duplicate the payment when it is also registered by hand at the same time`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val invoiceId = createInvoice(paymentMethod = "lightning")

        runBlocking(Dispatchers.IO) {
            val notifiedPayment =
                async {
                    invoiceServiceWith(fakeLightningBackend)
                        .registerReceivedLightningPayment(receivedPaymentNotification("freelance-payment-hash"))
                }
            val manualPayment =
                async {
                    runCatching {
                        freelanceInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(cashMethodId))
                    }
                }
            assertFalse(assertRegistered(notifiedPayment.await()).wasPaidTwice)
            manualPayment.await()
        }

        assertEquals(listOf("BTC"), paymentMethodNamesForInvoice(invoiceId))
    }

    @Test
    fun `records both payments when a manually paid invoice receives its lightning payment`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val invoiceId = createManuallyPaidLightningInvoice(cashMethodId)

        val receivedPayment = assertRegistered(registerReceivedPayment(freelanceInvoiceService, "freelance-payment-hash"))
        val repeatedPayment = assertRegistered(registerReceivedPayment(freelanceInvoiceService, "freelance-payment-hash"))

        assertTrue(receivedPayment.wasPaidTwice)
        assertTrue(repeatedPayment.wasPaidTwice)
        assertEquals(
            listOf("Cash", "BTC"),
            repeatedPayment.freelanceInvoice.payments.map { invoicePayment ->
                invoicePayment.paymentMethodName
            },
        )
        assertEquals(listOf(true, false), repeatedPayment.freelanceInvoice.payments.map { invoicePayment -> invoicePayment.canBeUndone })

        val invoiceAfterUndo = runBlocking { freelanceInvoiceService.undoManualPayment(invoiceId) }

        assertEquals("paid", invoiceAfterUndo.status)
        assertEquals("BTC", invoiceAfterUndo.payments.single().paymentMethodName)
        assertEquals(1, transaction { PaymentEntity.all().count() })
    }

    @Test
    fun `does not report a double payment when the lightning payment completes a partial one`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        ExposedTestDb.seedPaymentMethod("Bank Transfer")
        val invoiceId = createInvoice(paymentMethod = "lightning")
        transaction { findInvoice(invoiceId).paymentMethod = "bank" }
        runBlocking { freelanceInvoiceService.payFreelanceInvoice(invoiceId, PayFreelanceInvoiceRequest(amountCents = 4_000)) }

        val receivedPayment = assertRegistered(registerReceivedPayment(freelanceInvoiceService, "freelance-payment-hash"))

        assertFalse(receivedPayment.wasPaidTwice)
        assertEquals("paid", receivedPayment.freelanceInvoice.status)
    }

    @Test
    fun `uses the notified amount when the node cannot confirm the payment`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val failingInvoiceService = invoiceServiceWith(lightningBackendWithLookup { throw PhoenixServiceException("Node is down") })
        createInvoice(paymentMethod = "lightning", invoiceService = failingInvoiceService)

        val receivedPayment = assertRegistered(registerReceivedPayment(failingInvoiceService, "lookup-hash"))

        assertEquals("paid", receivedPayment.freelanceInvoice.status)
        val recordedPayment = transaction { PaymentEntity.all().single() }
        assertEquals(21_000, recordedPayment.satoshiAmount)
        assertNull(recordedPayment.lightningFeeSat)
    }

    @Test
    fun `does not register a notified payment the node reports as unpaid`() {
        val unpaidInvoiceService = invoiceServiceWith(FakeLightningBackend("unpaid-hash", incomingPaymentIsPaid = false))
        val invoiceId = createInvoice(paymentMethod = "lightning", invoiceService = unpaidInvoiceService)

        assertEquals(ReceivedInvoicePaymentResult.NotRegistered, registerReceivedPayment(unpaidInvoiceService, "unpaid-hash"))
        assertEquals("generated", unpaidInvoiceService.getFreelanceInvoiceById(invoiceId)?.status)
    }

    @Test
    fun `ignores payments of other invoices without asking the node`() {
        val invoiceService = invoiceServiceWith(lightningBackendWithLookup { error("The node should not be asked") })
        createInvoice(paymentMethod = "lightning", invoiceService = invoiceService)

        assertEquals(ReceivedInvoicePaymentResult.NotRegistered, registerReceivedPayment(invoiceService, "store-sale-hash"))
        assertEquals(ReceivedInvoicePaymentResult.NotRegistered, registerReceivedPayment(invoiceService, null))
        assertEquals(0, transaction { PaymentEntity.all().count() })
    }

    private fun createManuallyPaidLightningInvoice(paymentMethodId: String): String {
        val unpaidInvoiceService =
            invoiceServiceWith(FakeLightningBackend("freelance-payment-hash", incomingPaymentIsPaid = false))
        val invoiceId = createInvoice(paymentMethod = "lightning", invoiceService = unpaidInvoiceService)
        runBlocking { unpaidInvoiceService.registerManualPayment(invoiceId, RegisterManualInvoicePaymentRequest(paymentMethodId)) }
        return invoiceId
    }

    private fun receivedPaymentNotification(paymentHash: String?) =
        PaymentNotification(type = "payment_received", amountSat = 21_000, paymentHash = paymentHash)

    private fun registerReceivedPayment(
        invoiceService: FreelanceInvoiceService,
        paymentHash: String?,
    ): ReceivedInvoicePaymentResult =
        runBlocking { invoiceService.registerReceivedLightningPayment(receivedPaymentNotification(paymentHash)) }

    private fun assertRegistered(receivedPayment: ReceivedInvoicePaymentResult): ReceivedInvoicePaymentResult.Registered =
        assertIs<ReceivedInvoicePaymentResult.Registered>(receivedPayment)

    private fun findInvoice(invoiceId: String): InvoiceEntity = InvoiceEntity.findById(UUID.fromString(invoiceId))!!

    private fun invoiceServiceWith(lightningBackend: LightningBackend) =
        FreelanceInvoiceService(environment, lightningBackend, WalletRateService())

    private fun lightningBackendWithLookup(lookupIncomingPayment: suspend () -> IncomingPayment): LightningBackend =
        object : LightningBackend by FakeLightningBackend("lookup-hash") {
            override suspend fun getIncomingPayment(paymentHash: String): IncomingPayment = lookupIncomingPayment()
        }

    private fun createInvoice(
        paymentMethod: String,
        hourlyRateCents: Int = 10_000,
        invoiceService: FreelanceInvoiceService = freelanceInvoiceService,
    ): String {
        val payoutAccountId = if (paymentMethod == "bank") ExposedTestDb.seedPayoutAccount() else null
        val clientId = ExposedTestDb.seedFreelanceClient(paymentMethod = paymentMethod, payoutAccountId = payoutAccountId)
        val projectId = ExposedTestDb.seedFreelanceProject(clientId = clientId, hourlyRateCents = hourlyRateCents)
        ExposedTestDb.seedTimeEntry(projectId, ExposedTestDb.seedTask("Development"), entryDate = "2026-08-19", durationMinutes = 60)
        return runBlocking {
            invoiceService
                .createDraftInvoice(
                    CreateFreelanceInvoiceRequest(
                        clientId = clientId,
                        periodStart = "2026-08-17",
                        periodEnd = "2026-08-23",
                        exchangeRate = 50_000.0,
                        exchangeRateCurrency = "USD",
                    ),
                ).id
        }
    }

    private fun createFreelanceInvoiceFixture(): FreelanceInvoiceFixture {
        val currencyId = ExposedTestDb.seedCurrency("USD")
        val payoutAccountId = ExposedTestDb.seedPayoutAccount(currencyId = currencyId)
        val clientId = ExposedTestDb.seedFreelanceClient(currencyId = currencyId, payoutAccountId = payoutAccountId)
        val otherClientId = ExposedTestDb.seedFreelanceClient(name = "Other Client", currencyId = currencyId)
        val projectId = ExposedTestDb.seedFreelanceProject(clientId = clientId, hourlyRateCents = 10_000)
        val nonBillableProjectId =
            ExposedTestDb.seedFreelanceProject(clientId = clientId, name = "Internal", isBillable = false)
        val otherProjectId = ExposedTestDb.seedFreelanceProject(clientId = otherClientId, name = "Other")
        return FreelanceInvoiceFixture(
            clientId = clientId,
            projectId = projectId,
            nonBillableProjectId = nonBillableProjectId,
            otherProjectId = otherProjectId,
            developmentTaskId = ExposedTestDb.seedTask("Development"),
            designTaskId = ExposedTestDb.seedTask("Design"),
        )
    }

    private fun timeEntryIsLocked(
        timeEntryId: String,
        invoiceId: String,
    ): Boolean =
        transaction {
            val timeEntry =
                TimeEntryEntity
                    .find {
                        TimeEntriesTable.id eq EntityID(UUID.fromString(timeEntryId), TimeEntriesTable)
                    }.single()
            timeEntry.isLocked && timeEntry.invoiceId?.value?.toString() == invoiceId
        }

    private fun timeEntryIsLocked(timeEntryId: String): Boolean =
        transaction {
            val timeEntry =
                TimeEntryEntity
                    .find {
                        TimeEntriesTable.id eq EntityID(UUID.fromString(timeEntryId), TimeEntriesTable)
                    }.single()
            timeEntry.isLocked || timeEntry.invoiceId != null
        }

    private fun invoiceCount(): Long =
        transaction {
            InvoiceEntity.all().count()
        }

    private fun paymentMethodNamesForInvoice(invoiceId: String): List<String> =
        transaction {
            val freelancePaymentIds =
                InvoicePaymentsTable
                    .selectAll()
                    .where {
                        InvoicePaymentsTable.invoiceId eq EntityID(UUID.fromString(invoiceId), InvoicesTable)
                    }.map { invoicePaymentRow -> invoicePaymentRow[InvoicePaymentsTable.paymentId] }

            PaymentEntity
                .find { PaymentsTable.id inList freelancePaymentIds }
                .map { freelancePayment ->
                    PaymentMethodEntity.findById(freelancePayment.methodId)!!.name
                }
        }

    private data class FreelanceInvoiceFixture(
        val clientId: String,
        val projectId: String,
        val nonBillableProjectId: String,
        val otherProjectId: String,
        val developmentTaskId: String,
        val designTaskId: String,
    )
}
