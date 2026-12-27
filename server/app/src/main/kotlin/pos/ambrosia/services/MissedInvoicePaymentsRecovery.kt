package pos.ambrosia.services

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import pos.ambrosia.logger
import kotlin.time.Duration.Companion.seconds

class MissedInvoicePaymentsRecovery(
    private val freelanceInvoiceService: FreelanceInvoiceService,
    private val incomingLightningPaymentHandler: IncomingLightningPaymentHandler,
    private val lightningBackend: LightningBackend = ActiveLightningBackend,
) {
    fun start(scope: CoroutineScope) {
        scope.launch(Dispatchers.IO) {
            try {
                recoverMissedPayments()
            } catch (cancellationException: CancellationException) {
                throw cancellationException
            } catch (recoveryException: Exception) {
                logger.error("Failed to recover missed freelance invoice payments: ${recoveryException.message}")
            }
        }
    }

    internal suspend fun recoverMissedPayments() {
        waitForLightningNode()
        val missedPayments = freelanceInvoiceService.findUnregisteredReceivedPayments()
        missedPayments.forEach { missedPayment -> incomingLightningPaymentHandler.handle(missedPayment) }
        if (missedPayments.isNotEmpty()) {
            logger.info("Recovered ${missedPayments.size} freelance invoice payments received while the server was off")
        }
    }

    private suspend fun waitForLightningNode() {
        val initialNodeFailure = findLightningNodeFailure() ?: return
        logger.warn("Waiting for the Lightning node to check missed invoice payments: ${initialNodeFailure.message}")

        var retryDelay = INITIAL_RETRY_DELAY
        do {
            delay(retryDelay)
            retryDelay = minOf(retryDelay * 2, MAX_RETRY_DELAY)
        } while (findLightningNodeFailure() != null)
    }

    private suspend fun findLightningNodeFailure(): Exception? =
        try {
            lightningBackend.getNodeInfo()
            null
        } catch (cancellationException: CancellationException) {
            throw cancellationException
        } catch (nodeException: Exception) {
            nodeException
        }

    private companion object {
        val INITIAL_RETRY_DELAY = 1.seconds
        val MAX_RETRY_DELAY = 60.seconds
    }
}
