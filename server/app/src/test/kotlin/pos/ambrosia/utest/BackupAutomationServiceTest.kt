package pos.ambrosia.utest

import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Before
import pos.ambrosia.services.BackupAutomationService
import pos.ambrosia.utils.ExposedTestDb
import java.io.File
import java.nio.file.Files
import java.nio.file.attribute.FileTime
import java.time.Instant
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

    @Test
    fun `findMostRecentBackupFile returns null when the automatic-backups directory does not exist`() =
        runBlocking {
            val missingAutomaticBackupsDirectory = Files.createTempDirectory("backupAutomationServiceTestMissing").resolve("not-created")
            val automationService = BackupAutomationService(automaticBackupsDirectory = missingAutomaticBackupsDirectory)

            assertNull(automationService.findMostRecentBackupFile())
        }

    @Test
    fun `findMostRecentBackupFile returns null when no automatic backup file exists yet`() =
        runBlocking {
            val automaticBackupsDirectory = Files.createTempDirectory("backupAutomationServiceTestEmpty")
            val automationService = BackupAutomationService(automaticBackupsDirectory = automaticBackupsDirectory)

            assertNull(automationService.findMostRecentBackupFile())
        }

    @Test
    fun `findMostRecentBackupFile ignores files that do not match the automatic backup naming pattern`() =
        runBlocking {
            val automaticBackupsDirectory = Files.createTempDirectory("backupAutomationServiceTestUnrelated")
            Files.write(automaticBackupsDirectory.resolve("not-a-backup.txt"), "irrelevant".toByteArray())
            val automationService = BackupAutomationService(automaticBackupsDirectory = automaticBackupsDirectory)

            assertNull(automationService.findMostRecentBackupFile())
        }

    @Test
    fun `findMostRecentBackupFile returns the most recently modified automatic backup file`() =
        runBlocking {
            val automaticBackupsDirectory = Files.createTempDirectory("backupAutomationServiceTestMultiple")
            val staleBackupFile = automaticBackupsDirectory.resolve("ambrosia-backup-1000.zip")
            val recentBackupFile = automaticBackupsDirectory.resolve("ambrosia-backup-2000.zip")
            Files.write(staleBackupFile, "stale-backup-bytes".toByteArray())
            Files.write(recentBackupFile, "recent-backup-bytes".toByteArray())
            Files.setLastModifiedTime(staleBackupFile, FileTime.from(Instant.now().minusSeconds(3600)))
            Files.setLastModifiedTime(recentBackupFile, FileTime.from(Instant.now()))
            val automationService = BackupAutomationService(automaticBackupsDirectory = automaticBackupsDirectory)

            assertEquals(recentBackupFile, automationService.findMostRecentBackupFile())
        }
}
