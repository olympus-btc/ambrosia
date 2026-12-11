package pos.ambrosia.services

import io.ktor.server.application.Application
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import pos.ambrosia.datadir
import pos.ambrosia.logger
import pos.ambrosia.utils.isElectronDeployment
import pos.ambrosia.utils.isLocalPhoenixdDeployment
import java.nio.file.Files
import java.nio.file.Paths

class BackupAutomationScheduler(
    private val backupAutomationService: BackupAutomationService,
    private val backupService: BackupService,
    private val configService: ConfigService,
    private val backupAdminNotificationService: BackupAdminNotificationService,
    private val isLocalPhoenixd: Boolean,
    private val scope: CoroutineScope,
) {
    private var schedulerJob: Job? = null

    fun startChecking() {
        schedulerJob =
            scope.launch {
                while (isActive) {
                    runCatching { warnIfTemporarySpaceIsLow() }
                        .onFailure { logger.warn("Low disk space check for automatic backups failed: ${it.message}") }
                    runCatching { runBackupIfDue() }
                        .onFailure { logger.warn("Backup automation check failed: ${it.message}") }
                    delay(CHECK_INTERVAL_MS)
                }
            }
    }

    fun stop() {
        schedulerJob?.cancel()
        scope.cancel()
    }

    internal fun runBackupIfDue() {
        val attemptedAt = System.currentTimeMillis()
        if (!backupAutomationService.isBackupDue(attemptedAt)) return

        val automaticBackupsDirectory = Paths.get(datadir.toString(), BackupAutomationService.AUTOMATIC_BACKUPS_DIRECTORY_NAME)
        val businessName = configService.getConfig()?.businessName ?: "ambrosia"
        val backupFile = automaticBackupsDirectory.resolve(BackupService.buildBackupFileName(businessName))

        runCatching {
            Files.createDirectories(automaticBackupsDirectory)
            val databaseSnapshot = backupService.prepareExportSnapshot()
            Files.newOutputStream(backupFile).use { backupOutputStream ->
                backupService.exportAutomaticBackup(
                    businessName = businessName,
                    databaseSnapshot = databaseSnapshot,
                    backupOutputStream = backupOutputStream,
                    isLocalPhoenixd = isLocalPhoenixd,
                )
            }
        }.onSuccess {
            backupAutomationService.recordSuccess(attemptedAt)
            logger.info("Automatic backup completed: $backupFile")
        }.onFailure { backupFailure ->
            Files.deleteIfExists(backupFile)
            val failureReason = backupFailure.message ?: "Unknown error"
            backupAutomationService.recordFailure(attemptedAt, failureReason)
            backupAdminNotificationService.notifyAutomaticBackupFailed(failureReason)
            logger.warn("Automatic backup failed: ${backupFailure.message}")
        }
    }

    private fun warnIfTemporarySpaceIsLow() {
        if (!backupAutomationService.getStatus().enabled) return

        val requiredTemporarySpaceBytes = backupService.estimateRequiredTemporarySpaceBytes(isLocalPhoenixd)
        val availableTemporarySpaceBytes = Files.getFileStore(Paths.get(System.getProperty("java.io.tmpdir"))).usableSpace
        if (availableTemporarySpaceBytes < requiredTemporarySpaceBytes * LOW_TEMPORARY_SPACE_SAFETY_MULTIPLIER) {
            backupAdminNotificationService.notifyLowTemporarySpaceForAutomaticBackup(
                availableTemporarySpaceBytes,
                requiredTemporarySpaceBytes,
            )
        }
    }

    companion object {
        private const val CHECK_INTERVAL_MS = 60 * 60 * 1000L
        private const val LOW_TEMPORARY_SPACE_SAFETY_MULTIPLIER = 2

        fun createIfSupported(
            application: Application,
            backupService: BackupService,
        ): BackupAutomationScheduler? {
            if (isElectronDeployment()) {
                logger.info("Automatic backups are not available under an Electron deployment")
                return null
            }

            val scheduler =
                BackupAutomationScheduler(
                    BackupAutomationService(),
                    backupService,
                    ConfigService(),
                    BackupAdminNotificationService(),
                    application.isLocalPhoenixdDeployment(),
                    CoroutineScope(SupervisorJob() + Dispatchers.IO),
                )
            scheduler.startChecking()
            return scheduler
        }
    }
}
