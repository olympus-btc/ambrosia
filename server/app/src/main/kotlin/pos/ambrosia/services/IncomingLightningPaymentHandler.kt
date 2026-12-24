package pos.ambrosia.services

import kotlinx.coroutines.CancellationException
import pos.ambrosia.api.PaymentNotification
import pos.ambrosia.api.PaymentNotifier
import pos.ambrosia.logger

class IncomingLightningPaymentHandler(
    private val freelanceInvoiceService: FreelanceInvoiceService,
    private val walletAdminNotificationService: WalletAdminNotificationService,
    private val broadcastPayment: suspend (PaymentNotification) -> Unit = PaymentNotifier::broadcast,
) {
    suspend fun handle(paymentNotification: PaymentNotification) {
        val receivedInvoicePayment = registerInvoicePayment(paymentNotification)
        broadcastPayment(paymentNotification)
        when (receivedInvoicePayment) {
            is ReceivedInvoicePaymentResult.Registered -> {
                walletAdminNotificationService.notifyInvoicePaid(
                    paymentNotification = paymentNotification,
                    freelanceInvoice = receivedInvoicePayment.freelanceInvoice,
                    wasPaidTwice = receivedInvoicePayment.wasPaidTwice,
                )
            }

            ReceivedInvoicePaymentResult.NotRegistered -> {
                walletAdminNotificationService.notifyIncomingPaymentReceived(paymentNotification)
            }
        }
    }

    private suspend fun registerInvoicePayment(paymentNotification: PaymentNotification): ReceivedInvoicePaymentResult {
        if (!paymentNotification.isPaymentReceived()) return ReceivedInvoicePaymentResult.NotRegistered

        return try {
            freelanceInvoiceService.registerReceivedLightningPayment(paymentNotification)
        } catch (cancellationException: CancellationException) {
            throw cancellationException
        } catch (registrationException: Exception) {
            logger.error("Failed to register the Lightning payment of a freelance invoice: ${registrationException.message}")
            ReceivedInvoicePaymentResult.NotRegistered
        }
    }
}
