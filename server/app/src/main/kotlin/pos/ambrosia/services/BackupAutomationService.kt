package pos.ambrosia.services

import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import pos.ambrosia.db.tables.BackupAutomationEntity
import pos.ambrosia.models.BackupAutomationStatus
import java.util.concurrent.TimeUnit

class BackupAutomationService {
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

    fun isBackupDue(now: Long): Boolean =
        transaction {
            val entity = BackupAutomationEntity.findById(1) ?: return@transaction false
            if (!entity.enabled) return@transaction false

            val lastSuccessfulBackupAt = entity.lastSuccessfulBackupAt ?: return@transaction true
            now - lastSuccessfulBackupAt >= TimeUnit.DAYS.toMillis(entity.cadenceDays.toLong())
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

    companion object {
        const val DEFAULT_CADENCE_DAYS = 1
    }
}
