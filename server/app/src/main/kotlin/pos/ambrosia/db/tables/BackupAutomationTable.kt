package pos.ambrosia.db.tables

import org.jetbrains.exposed.v1.core.dao.id.EntityID
import org.jetbrains.exposed.v1.core.dao.id.IntIdTable
import org.jetbrains.exposed.v1.dao.IntEntity
import org.jetbrains.exposed.v1.dao.IntEntityClass

object BackupAutomationTable : IntIdTable("backup_automation") {
    val enabled = bool("enabled").default(false)
    val cadenceDays = integer("cadence_days").default(1)
    val lastSuccessfulBackupAt = long("last_successful_backup_at").nullable()
    val lastAttemptAt = long("last_attempt_at").nullable()
    val lastFailureReason = text("last_failure_reason").nullable()
}

class BackupAutomationEntity(
    id: EntityID<Int>,
) : IntEntity(id) {
    companion object : IntEntityClass<BackupAutomationEntity>(BackupAutomationTable)

    var enabled by BackupAutomationTable.enabled
    var cadenceDays by BackupAutomationTable.cadenceDays
    var lastSuccessfulBackupAt by BackupAutomationTable.lastSuccessfulBackupAt
    var lastAttemptAt by BackupAutomationTable.lastAttemptAt
    var lastFailureReason by BackupAutomationTable.lastFailureReason
}
