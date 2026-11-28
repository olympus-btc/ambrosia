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
    private val isLocalPhoenixd: Boolean,
    private val scope: CoroutineScope,
) {
    private var schedulerJob: Job? = null

    fun startChecking() {
        schedulerJob =
            scope.launch {
                while (isActive) {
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
        val now = System.currentTimeMillis()
        if (!backupAutomationService.isBackupDue(now)) return

        val automaticBackupsDirectory = Paths.get(datadir.toString(), "automatic-backups")
        val backupFile = automaticBackupsDirectory.resolve("ambrosia-backup-$now.zip")

        runCatching {
            Files.createDirectories(automaticBackupsDirectory)
            val databaseSnapshot = backupService.prepareExportSnapshot()
            val businessName = configService.getConfig()?.businessName ?: "ambrosia"
            Files.newOutputStream(backupFile).use { backupOutputStream ->
                backupService.exportAutomaticBackup(
                    businessName = businessName,
                    databaseSnapshot = databaseSnapshot,
                    backupOutputStream = backupOutputStream,
                    isLocalPhoenixd = isLocalPhoenixd,
                )
            }
        }.onSuccess {
            backupAutomationService.recordSuccess(now)
            logger.info("Automatic backup completed: $backupFile")
        }.onFailure { backupFailure ->
            Files.deleteIfExists(backupFile)
            backupAutomationService.recordFailure(now, backupFailure.message ?: "Unknown error")
            logger.warn("Automatic backup failed: ${backupFailure.message}")
        }
    }

    companion object {
        private const val CHECK_INTERVAL_MS = 60 * 60 * 1000L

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
                    application.isLocalPhoenixdDeployment(),
                    CoroutineScope(SupervisorJob() + Dispatchers.IO),
                )
            scheduler.startChecking()
            return scheduler
        }
    }
}
