package pos.ambrosia.utest

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.After
import org.junit.Before
import pos.ambrosia.services.AdminNotificationService
import pos.ambrosia.services.BackupAdminNotificationService
import pos.ambrosia.utils.ExposedTestDb
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

class BackupAdminNotificationServiceTest {
    private lateinit var databaseFile: File
    private lateinit var adminNotificationService: AdminNotificationService
    private lateinit var backupAdminNotificationService: BackupAdminNotificationService

    @Before
    fun setUp() {
        databaseFile = ExposedTestDb.connect()
        adminNotificationService = AdminNotificationService()
        backupAdminNotificationService = BackupAdminNotificationService(adminNotificationService)
    }

    @After
    fun tearDown() {
        ExposedTestDb.cleanup(databaseFile)
    }

    @Test
    fun `notifyAutomaticBackupFailed creates a failed backup notification with the failure reason`() {
        val adminRoleId = ExposedTestDb.seedRole("admin", isAdmin = true)
        val adminUserId = ExposedTestDb.seedUser("Ada", roleId = adminRoleId)

        backupAdminNotificationService.notifyAutomaticBackupFailed("Disk is full")

        val notification = adminNotificationService.getNotifications(adminUserId).single()
        val metadata = Json.parseToJsonElement(notification.metadataJson.orEmpty()).jsonObject

        assertEquals("backup", notification.category)
        assertEquals("backup.automatic.failed", notification.type)
        assertEquals("failed", notification.status)
        assertEquals("Backup scheduler", notification.actorUserName)
        assertEquals("system", notification.actorRole)
        assertEquals("Disk is full", metadata["failureReason"]?.jsonPrimitive?.content)
    }

    @Test
    fun `notifyAutomaticBackupFailed deduplicates repeated failures on the same day`() {
        val adminRoleId = ExposedTestDb.seedRole("admin", isAdmin = true)
        val adminUserId = ExposedTestDb.seedUser("Ada", roleId = adminRoleId)

        backupAdminNotificationService.notifyAutomaticBackupFailed("Disk is full")
        backupAdminNotificationService.notifyAutomaticBackupFailed("Disk is full")

        assertEquals(1, adminNotificationService.getNotifications(adminUserId).size)
    }

    @Test
    fun `notifyLowTemporarySpaceForAutomaticBackup creates a warning notification with the space metadata`() {
        val adminRoleId = ExposedTestDb.seedRole("admin", isAdmin = true)
        val adminUserId = ExposedTestDb.seedUser("Ada", roleId = adminRoleId)

        backupAdminNotificationService.notifyLowTemporarySpaceForAutomaticBackup(
            availableTemporarySpaceBytes = 1_000_000,
            requiredTemporarySpaceBytes = 5_000_000,
        )

        val notification = adminNotificationService.getNotifications(adminUserId).single()
        val metadata = Json.parseToJsonElement(notification.metadataJson.orEmpty()).jsonObject

        assertEquals("backup", notification.category)
        assertEquals("backup.automatic.low_disk_space", notification.type)
        assertEquals("warning", notification.status)
        assertEquals("1000000", metadata["availableTemporarySpaceBytes"]?.jsonPrimitive?.content)
        assertEquals("5000000", metadata["requiredTemporarySpaceBytes"]?.jsonPrimitive?.content)
    }
}
