package pos.ambrosia.services

import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import pos.ambrosia.datadir
import pos.ambrosia.db.tables.BackupAutomationEntity
import pos.ambrosia.models.BackupAutomationStatus
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.util.concurrent.TimeUnit

class BackupAutomationService(
    private val automaticBackupsDirectory: Path = Paths.get(datadir.toString(), AUTOMATIC_BACKUPS_DIRECTORY_NAME),
) {
    private fun toStatus(entity: BackupAutomationEntity): BackupAutomationStatus =
        BackupAutomationStatus(
            enabled = entity.enabled,
            cadenceDays = entity.cadenceDays,
            lastSuccessfulBackupAt = entity.lastSuccessfulBackupAt,
            lastAttemptAt = entity.lastAttemptAt,
            lastFailureReason = entity.lastFailureReason,
        )

    fun getStatus(): BackupAutomationStatus =
        transaction {
            BackupAutomationEntity.findById(1)?.let { toStatus(it) }
                ?: BackupAutomationStatus(
                    enabled = false,
                    cadenceDays = DEFAULT_CADENCE_DAYS,
                    lastSuccessfulBackupAt = null,
                    lastAttemptAt = null,
                    lastFailureReason = null,
                )
        }

    fun updateSettings(
        enabled: Boolean,
        cadenceDays: Int,
    ): BackupAutomationStatus =
        transaction {
            val entity = findOrCreateEntity()
            entity.enabled = enabled
            entity.cadenceDays = cadenceDays
            toStatus(entity)
        }

    fun isBackupDue(attemptedAt: Long): Boolean =
        transaction {
            val entity = BackupAutomationEntity.findById(1) ?: return@transaction false
            if (!entity.enabled) return@transaction false

            val lastSuccessfulBackupAt = entity.lastSuccessfulBackupAt ?: return@transaction true
            attemptedAt - lastSuccessfulBackupAt >= TimeUnit.DAYS.toMillis(entity.cadenceDays.toLong())
        }

    fun recordSuccess(completedAt: Long) {
        transaction {
            val entity = findOrCreateEntity()
            entity.lastAttemptAt = completedAt
            entity.lastSuccessfulBackupAt = completedAt
            entity.lastFailureReason = null
        }
    }

    fun recordFailure(
        attemptedAt: Long,
        failureReason: String,
    ) {
        transaction {
            val entity = findOrCreateEntity()
            entity.lastAttemptAt = attemptedAt
            entity.lastFailureReason = failureReason
        }
    }

    private fun findOrCreateEntity(): BackupAutomationEntity = BackupAutomationEntity.findById(1) ?: BackupAutomationEntity.new(1) {}

    fun findMostRecentBackupFile(): Path? {
        if (!Files.exists(automaticBackupsDirectory)) return null
        Files.newDirectoryStream(automaticBackupsDirectory, "ambrosia-backup-*.zip").use { candidateBackupFiles ->
            return candidateBackupFiles.maxByOrNull { candidateBackupFile -> Files.getLastModifiedTime(candidateBackupFile) }
        }
    }

    companion object {
        const val DEFAULT_CADENCE_DAYS = 1
        const val AUTOMATIC_BACKUPS_DIRECTORY_NAME = "automatic-backups"
    }
}
