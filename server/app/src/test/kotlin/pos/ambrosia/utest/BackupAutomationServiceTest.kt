package pos.ambrosia.utest

import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Before
import pos.ambrosia.services.BackupAutomationService
import pos.ambrosia.utils.ExposedTestDb
import java.io.File
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class BackupAutomationServiceTest {
    private lateinit var databaseFile: File
    private val service = BackupAutomationService()

    @Before
    fun setUp() {
        databaseFile = ExposedTestDb.connect()
    }

    @After
    fun tearDown() {
        ExposedTestDb.cleanup(databaseFile)
    }

    @Test
    fun `getStatus returns disabled defaults when never configured`() =
        runBlocking {
            val status = service.getStatus()

            assertFalse(status.enabled)
            assertEquals(1, status.cadenceDays)
            assertNull(status.lastSuccessfulBackupAt)
            assertNull(status.lastAttemptAt)
            assertNull(status.lastFailureReason)
        }

    @Test
    fun `updateSettings creates settings when none exist`() =
        runBlocking {
            val status = service.updateSettings(enabled = true, cadenceDays = 3)

            assertTrue(status.enabled)
            assertEquals(3, status.cadenceDays)
            assertEquals(status, service.getStatus())
        }

    @Test
    fun `updateSettings replaces existing settings`() =
        runBlocking {
            service.updateSettings(enabled = true, cadenceDays = 3)

            val status = service.updateSettings(enabled = false, cadenceDays = 7)

            assertFalse(status.enabled)
            assertEquals(7, status.cadenceDays)
            assertEquals(status, service.getStatus())
        }

    @Test
    fun `isBackupDue is false when no settings row exists`() =
        runBlocking {
            assertFalse(service.isBackupDue(System.currentTimeMillis()))
        }

    @Test
    fun `isBackupDue is false when automation is disabled`() =
        runBlocking {
            service.updateSettings(enabled = false, cadenceDays = 1)

            assertFalse(service.isBackupDue(System.currentTimeMillis()))
        }

    @Test
    fun `isBackupDue is true when enabled and never backed up before`() =
        runBlocking {
            service.updateSettings(enabled = true, cadenceDays = 1)

            assertTrue(service.isBackupDue(System.currentTimeMillis()))
        }

    @Test
    fun `isBackupDue is false when enabled but the cadence has not elapsed yet`() =
        runBlocking {
            service.updateSettings(enabled = true, cadenceDays = 1)
            val lastSuccessfulBackupAt = System.currentTimeMillis()
            service.recordSuccess(lastSuccessfulBackupAt)

            val now = lastSuccessfulBackupAt + TimeUnit.HOURS.toMillis(1)

            assertFalse(service.isBackupDue(now))
        }

    @Test
    fun `isBackupDue is true when enabled and the cadence has elapsed`() =
        runBlocking {
            service.updateSettings(enabled = true, cadenceDays = 1)
            val lastSuccessfulBackupAt = System.currentTimeMillis()
            service.recordSuccess(lastSuccessfulBackupAt)

            val now = lastSuccessfulBackupAt + TimeUnit.DAYS.toMillis(2)

            assertTrue(service.isBackupDue(now))
        }

    @Test
    fun `isBackupDue is true exactly at the cadence boundary`() =
        runBlocking {
            service.updateSettings(enabled = true, cadenceDays = 1)
            val lastSuccessfulBackupAt = System.currentTimeMillis()
            service.recordSuccess(lastSuccessfulBackupAt)

            val now = lastSuccessfulBackupAt + TimeUnit.DAYS.toMillis(1)

            assertTrue(service.isBackupDue(now))
        }

    @Test
    fun `recordSuccess updates lastSuccessfulBackupAt and clears a previous failure reason`() =
        runBlocking {
            service.recordFailure(System.currentTimeMillis(), "Disk full")

            val completedAt = System.currentTimeMillis()
            service.recordSuccess(completedAt)

            val status = service.getStatus()
            assertEquals(completedAt, status.lastSuccessfulBackupAt)
            assertEquals(completedAt, status.lastAttemptAt)
            assertNull(status.lastFailureReason)
        }

    @Test
    fun `recordFailure sets lastAttemptAt and lastFailureReason without touching lastSuccessfulBackupAt`() =
        runBlocking {
            val successfulAt = System.currentTimeMillis()
            service.recordSuccess(successfulAt)

            val failedAt = successfulAt + TimeUnit.DAYS.toMillis(1)
            service.recordFailure(failedAt, "Disk full")

            val status = service.getStatus()
            assertEquals(successfulAt, status.lastSuccessfulBackupAt)
            assertEquals(failedAt, status.lastAttemptAt)
            assertEquals("Disk full", status.lastFailureReason)
        }
}
