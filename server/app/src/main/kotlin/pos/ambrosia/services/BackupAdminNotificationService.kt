package pos.ambrosia.services

import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import pos.ambrosia.logger
import pos.ambrosia.models.AdminNotificationCategories
import pos.ambrosia.models.AdminNotificationEvent
import pos.ambrosia.models.AdminNotificationStatuses
import pos.ambrosia.models.BackupAdminNotificationTypes
import java.time.LocalDate

class BackupAdminNotificationService(
    private val adminNotificationService: AdminNotificationService = AdminNotificationService(),
) {
    fun notifyAutomaticBackupFailed(failureReason: String) {
        createBackupNotification(
            AdminNotificationEvent(
                category = AdminNotificationCategories.BACKUP,
                type = BackupAdminNotificationTypes.AUTOMATIC_BACKUP_FAILED,
                title = "Automatic backup failed",
                body = "The scheduled automatic backup failed: $failureReason",
                actorUserName = "Backup scheduler",
                actorRole = "system",
                status = AdminNotificationStatuses.FAILED,
                dedupeKey = "${BackupAdminNotificationTypes.AUTOMATIC_BACKUP_FAILED}:${LocalDate.now()}",
                metadataJson = buildJsonObject { put("failureReason", failureReason) }.toString(),
            ),
        )
    }

    fun notifyLowTemporarySpaceForAutomaticBackup(
        availableTemporarySpaceBytes: Long,
        requiredTemporarySpaceBytes: Long,
    ) {
        createBackupNotification(
            AdminNotificationEvent(
                category = AdminNotificationCategories.BACKUP,
                type = BackupAdminNotificationTypes.AUTOMATIC_BACKUP_LOW_DISK_SPACE,
                title = "Low disk space for automatic backups",
                body =
                    "Only $availableTemporarySpaceBytes bytes are free for backup snapshots, but roughly " +
                        "$requiredTemporarySpaceBytes bytes are needed — the next automatic backup may fail.",
                actorUserName = "Backup scheduler",
                actorRole = "system",
                status = AdminNotificationStatuses.WARNING,
                dedupeKey = "${BackupAdminNotificationTypes.AUTOMATIC_BACKUP_LOW_DISK_SPACE}:${LocalDate.now()}",
                metadataJson =
                    buildJsonObject {
                        put("availableTemporarySpaceBytes", availableTemporarySpaceBytes)
                        put("requiredTemporarySpaceBytes", requiredTemporarySpaceBytes)
                    }.toString(),
            ),
        )
    }

    private fun createBackupNotification(backupNotificationEvent: AdminNotificationEvent) {
        runCatching { adminNotificationService.createNotification(backupNotificationEvent) }
            .onFailure { notificationFailure ->
                logger.warn("Failed to create backup admin notification: ${notificationFailure.message}")
            }
    }
}
