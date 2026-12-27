package pos.ambrosia.utest

import io.ktor.server.engine.applicationEnvironment
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.After
import org.junit.Before
import pos.ambrosia.api.PaymentNotification
import pos.ambrosia.models.AdminNotification
import pos.ambrosia.models.CreateFreelanceInvoiceRequest
import pos.ambrosia.models.FreelanceInvoiceResponse
import pos.ambrosia.models.RegisterManualInvoicePaymentRequest
import pos.ambrosia.services.AdminNotificationService
import pos.ambrosia.services.FreelanceInvoiceService
import pos.ambrosia.services.IncomingLightningPaymentHandler
import pos.ambrosia.services.WalletAdminNotificationService
import pos.ambrosia.utils.ExposedTestDb
import pos.ambrosia.utils.FakeLightningBackend
import pos.ambrosia.utils.testJwtConfig
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

class IncomingLightningPaymentHandlerTest {
    private lateinit var databaseFile: File
    private lateinit var adminUserId: String
    private val environment = applicationEnvironment { config = testJwtConfig() }
    private val adminNotificationService = AdminNotificationService()
    private val paidInvoiceService = FreelanceInvoiceService(environment, FakeLightningBackend(INVOICE_PAYMENT_HASH))
    private val unpaidInvoiceService =
        FreelanceInvoiceService(environment, FakeLightningBackend(INVOICE_PAYMENT_HASH, incomingPaymentIsPaid = false))
    private val invoiceStatusesWhenBroadcast = mutableListOf<String>()
    private val incomingLightningPaymentHandler =
        IncomingLightningPaymentHandler(
            freelanceInvoiceService = paidInvoiceService,
            walletAdminNotificationService = WalletAdminNotificationService(adminNotificationService),
            broadcastPayment = {
                invoiceStatusesWhenBroadcast.addAll(paidInvoiceService.getFreelanceInvoices().map { invoice -> invoice.status })
            },
        )

    @Before
    fun setUp() {
        databaseFile = ExposedTestDb.connect()
        adminUserId = ExposedTestDb.seedUser("Ada", roleId = ExposedTestDb.seedRole("admin", isAdmin = true))
    }

    @After
    fun tearDown() {
        ExposedTestDb.cleanup(databaseFile)
    }

    @Test
    fun `marks the invoice as paid before broadcasting and notifies it once`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val invoice = createLightningInvoice()

        handlePayment(INVOICE_PAYMENT_HASH)
        handlePayment(INVOICE_PAYMENT_HASH)

        assertEquals(listOf("paid", "paid"), invoiceStatusesWhenBroadcast)
        val notification = notifications().single()
        assertEquals("wallet.invoice.paid", notification.type)
        assertEquals("success", notification.status)
        assertEquals(invoice.invoiceNumber, metadataValue(notification, "invoiceNumber"))
        assertEquals(invoice.clientName, metadataValue(notification, "clientName"))
        assertEquals("21000", metadataValue(notification, "amountSats"))
    }

    @Test
    fun `warns when a manually paid invoice receives its lightning payment`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val invoice = createLightningInvoice()
        runBlocking { unpaidInvoiceService.registerManualPayment(invoice.id, RegisterManualInvoicePaymentRequest(cashMethodId)) }

        handlePayment(INVOICE_PAYMENT_HASH)

        val notification = notifications().single()
        assertEquals("wallet.invoice.paid_twice", notification.type)
        assertEquals("warning", notification.status)
    }

    @Test
    fun `keeps the wallet notification for payments without an invoice`() {
        handlePayment("store-sale-hash")

        assertEquals("wallet.payment.received", notifications().single().type)
    }

    @Test
    fun `falls back to the wallet notification when the invoice payment cannot be registered`() {
        createLightningInvoice()

        handlePayment(INVOICE_PAYMENT_HASH)

        assertEquals("wallet.payment.received", notifications().single().type)
        assertEquals(listOf("generated"), invoiceStatusesWhenBroadcast)
    }

    @Test
    fun `ignores other node events for invoices and notifications`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        createLightningInvoice()

        handlePayment(INVOICE_PAYMENT_HASH, type = "payment_sent")

        assertEquals(emptyList(), notifications())
        assertEquals(listOf("generated"), invoiceStatusesWhenBroadcast)
    }

    private fun handlePayment(
        paymentHash: String,
        type: String = "payment_received",
    ) = runBlocking {
        incomingLightningPaymentHandler.handle(PaymentNotification(type = type, amountSat = 21_000, paymentHash = paymentHash))
    }

    private fun notifications(): List<AdminNotification> = adminNotificationService.getNotifications(adminUserId)

    private fun metadataValue(
        notification: AdminNotification,
        metadataKey: String,
    ): String? =
        Json
            .parseToJsonElement(notification.metadataJson.orEmpty())
            .jsonObject[metadataKey]
            ?.jsonPrimitive
            ?.content

    private fun createLightningInvoice(): FreelanceInvoiceResponse {
        val clientId = ExposedTestDb.seedFreelanceClient(paymentMethod = "lightning")
        val projectId = ExposedTestDb.seedFreelanceProject(clientId = clientId, hourlyRateCents = 10_000)
        ExposedTestDb.seedTimeEntry(projectId, ExposedTestDb.seedTask("Development"), entryDate = "2026-08-19", durationMinutes = 60)
        return runBlocking {
            paidInvoiceService.createDraftInvoice(
                CreateFreelanceInvoiceRequest(
                    clientId = clientId,
                    periodStart = "2026-08-17",
                    periodEnd = "2026-08-23",
                    exchangeRate = 50_000.0,
                    exchangeRateCurrency = "USD",
                ),
            )
        }
    }

    private companion object {
        const val INVOICE_PAYMENT_HASH = "freelance-payment-hash"
    }
}
