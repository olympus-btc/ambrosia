package pos.ambrosia.utest

import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Before
import pos.ambrosia.models.Config
import pos.ambrosia.models.TicketDateFormat
import pos.ambrosia.services.ConfigService
import pos.ambrosia.utils.ExposedTestDb
import java.io.File
import java.time.ZoneId
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ConfigServiceTest {
    private lateinit var databaseFile: File
    private val service = ConfigService()

    @Before
    fun setUp() {
        databaseFile = ExposedTestDb.connect()
    }

    @After
    fun tearDown() {
        ExposedTestDb.cleanup(databaseFile)
    }

    @Test
    fun `getConfig returns null when not found`() =
        runBlocking {
            assertNull(service.getConfig())
        }

    @Test
    fun `updateConfig creates config when none exists`() =
        runBlocking {
            val config =
                Config(
                    businessType = "restaurant",
                    businessName = "Test Cafe",
                    businessAddress = "123 Lane",
                    businessPhone = "555",
                    businessEmail = "a@b.com",
                    businessTaxId = "T123",
                    businessLogoUrl = null,
                    businessTypeConfirmed = true,
                )

            val updated = service.updateConfig(config)

            assertTrue(updated)
            assertEquals(config, service.getConfig())
        }

    @Test
    fun `updateConfig replaces existing config`() =
        runBlocking {
            service.updateConfig(
                Config(
                    businessType = "restaurant",
                    businessName = "Old Name",
                    businessAddress = null,
                    businessPhone = null,
                    businessEmail = null,
                    businessTaxId = null,
                    businessLogoUrl = null,
                ),
            )

            val newConfig =
                Config(
                    businessType = "store",
                    businessName = "New Name",
                    businessAddress = "456 Ave",
                    businessPhone = "123",
                    businessEmail = "c@d.com",
                    businessTaxId = "T456",
                    businessLogoUrl = "logo.png",
                    businessTypeConfirmed = true,
                )
            val updated = service.updateConfig(newConfig)

            assertTrue(updated)
            assertEquals(newConfig, service.getConfig())
        }

    @Test
    fun `updateConfig persists a non-default timezone`() =
        runBlocking {
            service.updateConfig(
                Config(
                    businessType = "store",
                    businessName = "Test Store",
                    businessAddress = null,
                    businessPhone = null,
                    businessEmail = null,
                    businessTaxId = null,
                    businessLogoUrl = null,
                    timezone = "Europe/Madrid",
                ),
            )

            assertEquals("Europe/Madrid", service.getConfig()?.timezone)
        }

    @Test
    fun `updateConfig persists a non-default price step`() =
        runBlocking {
            service.updateConfig(
                Config(
                    businessType = "store",
                    businessName = "Test Store",
                    businessAddress = null,
                    businessPhone = null,
                    businessEmail = null,
                    businessTaxId = null,
                    businessLogoUrl = null,
                    priceStep = 0.5,
                ),
            )

            assertEquals(0.5, service.getConfig()?.priceStep)
        }

    @Test
    fun `updateConfig persists a fixed custom tip default type`() =
        runBlocking {
            service.updateConfig(
                Config(
                    businessType = "store",
                    businessName = "Test Store",
                    businessAddress = null,
                    businessPhone = null,
                    businessEmail = null,
                    businessTaxId = null,
                    businessLogoUrl = null,
                    customTipDefaultType = "fixed",
                ),
            )

            assertEquals("fixed", service.getConfig()?.customTipDefaultType)
        }

    @Test
    fun `updateConfig persists a non-default daily session reset hour`() =
        runBlocking {
            service.updateConfig(
                Config(
                    businessType = "store",
                    businessName = "Test Store",
                    businessAddress = null,
                    businessPhone = null,
                    businessEmail = null,
                    businessTaxId = null,
                    businessLogoUrl = null,
                    dailySessionResetHour = 23,
                ),
            )

            assertEquals(23, service.getConfig()?.dailySessionResetHour)
        }

    @Test
    fun `updateConfig persists a non-default lightning invoice expiry`() =
        runBlocking {
            service.updateConfig(
                Config(
                    businessType = "freelancer",
                    businessName = "Test Freelancer",
                    businessAddress = null,
                    businessPhone = null,
                    businessEmail = null,
                    businessTaxId = null,
                    businessLogoUrl = null,
                    lightningInvoiceExpiryDays = 30,
                ),
            )

            assertEquals(30, service.getConfig()?.lightningInvoiceExpiryDays)
        }

    @Test
    fun `updateConfig persists the lightning invoice description settings`() =
        runBlocking {
            service.updateConfig(
                Config(
                    businessType = "freelancer",
                    businessName = "Test Freelancer",
                    businessAddress = null,
                    businessPhone = null,
                    businessEmail = null,
                    businessTaxId = null,
                    businessLogoUrl = null,
                    lightningInvoiceDescriptionTemplate = "{{client.name}} {{invoice.number}}",
                    lightningInvoiceDescriptionDateFormat = TicketDateFormat.YEAR_MONTH_DAY,
                ),
            )

            val savedConfig = service.getConfig()
            assertEquals("{{client.name}} {{invoice.number}}", savedConfig?.lightningInvoiceDescriptionTemplate)
            assertEquals(TicketDateFormat.YEAR_MONTH_DAY, savedConfig?.lightningInvoiceDescriptionDateFormat)
        }

    @Test
    fun `getConfiguredZoneId returns the configured timezone`() =
        runBlocking {
            service.updateConfig(
                Config(
                    businessType = "store",
                    businessName = "Test Store",
                    businessAddress = null,
                    businessPhone = null,
                    businessEmail = null,
                    businessTaxId = null,
                    businessLogoUrl = null,
                    timezone = "Pacific/Kiritimati",
                ),
            )

            assertEquals(ZoneId.of("Pacific/Kiritimati"), service.getConfiguredZoneId())
        }

    @Test
    fun `getConfiguredZoneId falls back to America Mexico City when no config exists`() =
        runBlocking {
            assertEquals(ZoneId.of("America/Mexico_City"), service.getConfiguredZoneId())
        }
}
