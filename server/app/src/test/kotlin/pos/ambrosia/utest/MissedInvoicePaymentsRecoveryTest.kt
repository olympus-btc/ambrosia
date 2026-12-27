package pos.ambrosia.utest

import io.ktor.server.engine.applicationEnvironment
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Before
import pos.ambrosia.models.AdminNotification
import pos.ambrosia.models.CreateFreelanceInvoiceRequest
import pos.ambrosia.models.FreelanceInvoiceResponse
import pos.ambrosia.models.RegisterManualInvoicePaymentRequest
import pos.ambrosia.models.phoenix.NodeInfo
import pos.ambrosia.services.AdminNotificationService
import pos.ambrosia.services.FreelanceInvoiceService
import pos.ambrosia.services.IncomingLightningPaymentHandler
import pos.ambrosia.services.LightningBackend
import pos.ambrosia.services.MissedInvoicePaymentsRecovery
import pos.ambrosia.services.WalletAdminNotificationService
import pos.ambrosia.utils.ExposedTestDb
import pos.ambrosia.utils.FakeLightningBackend
import pos.ambrosia.utils.PhoenixServiceException
import pos.ambrosia.utils.testJwtConfig
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

class MissedInvoicePaymentsRecoveryTest {
    private lateinit var databaseFile: File
    private lateinit var adminUserId: String
    private val environment = applicationEnvironment { config = testJwtConfig() }
    private val adminNotificationService = AdminNotificationService()
    private val paidInvoiceService = FreelanceInvoiceService(environment, FakeLightningBackend(INVOICE_PAYMENT_HASH))
    private val unpaidInvoiceService =
        FreelanceInvoiceService(environment, FakeLightningBackend(INVOICE_PAYMENT_HASH, incomingPaymentIsPaid = false))
    private val incomingLightningPaymentHandler =
        IncomingLightningPaymentHandler(paidInvoiceService, WalletAdminNotificationService(adminNotificationService))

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
    fun `recovers once the payments received while the server was off`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        createLightningInvoice()

        recoverMissedPayments(FakeLightningBackend(INVOICE_PAYMENT_HASH))
        recoverMissedPayments(FakeLightningBackend(INVOICE_PAYMENT_HASH))

        val paidInvoice = paidInvoiceService.getFreelanceInvoices().single()
        assertEquals("paid", paidInvoice.status)
        assertEquals(1, paidInvoice.payments.size)
        assertEquals("wallet.invoice.paid", notifications().single().type)
    }

    @Test
    fun `recovers a second payment of a manually paid invoice`() {
        ExposedTestDb.seedPaymentMethod("BTC")
        val cashMethodId = ExposedTestDb.seedPaymentMethod("Cash")
        val invoice = createLightningInvoice()
        runBlocking { unpaidInvoiceService.registerManualPayment(invoice.id, RegisterManualInvoicePaymentRequest(cashMethodId)) }

        recoverMissedPayments(FakeLightningBackend(INVOICE_PAYMENT_HASH))

        assertEquals("wallet.invoice.paid_twice", notifications().single().type)
    }

    @Test
    fun `leaves invoices the node has not received unpaid`() {
        createLightningInvoice()

        recoverMissedPayments(FakeLightningBackend(INVOICE_PAYMENT_HASH), unpaidInvoiceService)

        assertEquals("generated", unpaidInvoiceService.getFreelanceInvoices().single().status)
        assertEquals(emptyList(), notifications())
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    @Test
    fun `waits longer between attempts until the lightning node answers`() =
        runTest {
            ExposedTestDb.seedPaymentMethod("BTC")
            createLightningInvoice()
            var nodeInfoRequests = 0
            val startingLightningBackend =
                object : LightningBackend by FakeLightningBackend(INVOICE_PAYMENT_HASH) {
                    override suspend fun getNodeInfo(): NodeInfo {
                        nodeInfoRequests += 1
                        if (nodeInfoRequests <= 8) throw PhoenixServiceException("Node is starting")
                        return FakeLightningBackend(INVOICE_PAYMENT_HASH).getNodeInfo()
                    }
                }

            MissedInvoicePaymentsRecovery(paidInvoiceService, incomingLightningPaymentHandler, startingLightningBackend)
                .recoverMissedPayments()

            assertEquals(9, nodeInfoRequests)
            assertEquals((1 + 2 + 4 + 8 + 16 + 32 + 60 + 60) * 1_000L, currentTime)
            assertEquals("paid", paidInvoiceService.getFreelanceInvoices().single().status)
        }

    private fun recoverMissedPayments(
        lightningBackend: LightningBackend,
        invoiceService: FreelanceInvoiceService = paidInvoiceService,
    ) = runBlocking {
        MissedInvoicePaymentsRecovery(invoiceService, incomingLightningPaymentHandler, lightningBackend).recoverMissedPayments()
    }

    private fun notifications(): List<AdminNotification> = adminNotificationService.getNotifications(adminUserId)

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
