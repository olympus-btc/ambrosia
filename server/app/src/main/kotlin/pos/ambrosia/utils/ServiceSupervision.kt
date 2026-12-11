package pos.ambrosia.utils

import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import pos.ambrosia.services.ActiveLightningBackend

private const val DEPLOYMENT_ENVIRONMENT_VARIABLE = "AMBROSIA_DEPLOYMENT"

fun ApplicationCall.isSystemdManaged(): Boolean = System.getenv("AMBROSIA_SERVICE_MANAGED") == "true"

fun ApplicationCall.canRestartSelf(): Boolean = isDockerMode() || isSystemdManaged()

fun isElectronDeployment(): Boolean = System.getenv(DEPLOYMENT_ENVIRONMENT_VARIABLE) == "electron"

fun Application.isPhoenixdRemoteDeployment(): Boolean =
    environment.config
        .propertyOrNull("phoenixd-remote")
        ?.getString()
        ?.toBoolean() ?: false

fun Application.isNwcModeDeployment(): Boolean =
    environment.config
        .propertyOrNull("nwc-uri")
        ?.getString()
        ?.isNotBlank() ?: false

fun Application.isLocalPhoenixdDeployment(): Boolean = !isPhoenixdRemoteDeployment() && !isNwcModeDeployment()

fun ApplicationCall.isPhoenixdRemote(): Boolean = application.isPhoenixdRemoteDeployment()

fun ApplicationCall.isNwcMode(): Boolean = application.isNwcModeDeployment()

fun ApplicationCall.isLocalPhoenixd(): Boolean = application.isLocalPhoenixdDeployment()

fun ApplicationCall.isLocalPhoenixdLogAvailable(): Boolean = isLocalPhoenixd() && !ActiveLightningBackend.isNwcActive()

fun ApplicationCall.deploymentModeName(): String =
    System.getenv(DEPLOYMENT_ENVIRONMENT_VARIABLE)?.takeIf { deploymentName -> deploymentName.isNotBlank() }
        ?: when {
            isDockerMode() -> "docker"
            isSystemdManaged() -> "systemd"
            else -> "manual"
        }

fun ApplicationCall.lightningBackendName(): String =
    when {
        ActiveLightningBackend.isNwcActive() || isNwcMode() -> "nwc"
        isPhoenixdRemote() -> "remote phoenixd"
        else -> "local phoenixd"
    }
