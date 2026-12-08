package pos.ambrosia.utils

import fr.acinq.lightning.payment.Bolt11Invoice

data class DecodedInvoice(
    val amountSat: Long?,
    val description: String?,
    val paymentHash: String?,
)

object Bolt11Decoder {
    fun extractDescription(invoice: String?): String? {
        if (invoice.isNullOrBlank()) return null
        return try {
            val parsedInvoice = Bolt11Invoice.read(invoice).get()
            parsedInvoice.description
        } catch (exception: Exception) {
            null
        }
    }

    fun decodeInvoice(invoice: String?): DecodedInvoice? {
        if (invoice.isNullOrBlank()) return null
        return try {
            val parsedInvoice = Bolt11Invoice.read(invoice).get()
            DecodedInvoice(
                amountSat = parsedInvoice.amount?.truncateToSatoshi()?.toLong(),
                description = parsedInvoice.description,
                paymentHash = parsedInvoice.paymentHash.toString(),
            )
        } catch (exception: Exception) {
            null
        }
    }

    fun extractAmountSat(invoice: String?): Long? {
        if (invoice.isNullOrBlank()) return null
        return try {
            val parsedInvoice = Bolt11Invoice.read(invoice).get()
            parsedInvoice.amount?.msat?.div(1000)
        } catch (exception: Exception) {
            null
        }
    }

    fun extractExpiresAtMillis(invoice: String?): Long? {
        if (invoice.isNullOrBlank()) return null
        return try {
            val parsedInvoice = Bolt11Invoice.read(invoice).get()
            val expirySeconds = parsedInvoice.expirySeconds ?: Bolt11Invoice.DEFAULT_EXPIRY_SECONDS.toLong()
            (parsedInvoice.timestampSeconds + expirySeconds) * 1000
        } catch (exception: Exception) {
            null
        }
    }

    fun extractPaymentHash(invoice: String?): String? {
        if (invoice.isNullOrBlank()) return null
        return try {
            val parsedInvoice = Bolt11Invoice.read(invoice).get()
            parsedInvoice.paymentHash.toHex()
        } catch (exception: Exception) {
            null
        }
    }
}
