package pos.ambrosia.models.phoenix

import kotlinx.serialization.Serializable
import pos.ambrosia.utils.requireInRange
import pos.ambrosia.utils.requireMaxLength
import java.sql.Timestamp

//region Payments
@Serializable
data class CreateInvoiceRequest(
    val description: String,
    val amountSat: Long? = null,
    val externalId: String? = null,
    val expirySeconds: Long? = null,
    val exchangeRate: Double? = null,
    val exchangeRateCurrency: String? = null,
    val fiatAmount: Double? = null,
) {
    init {
        requireMaxLength(description, 5000, "description")
        requireMaxLength(externalId, 500, "externalId")
        requireMaxLength(exchangeRateCurrency, 10, "exchangeRateCurrency")
        requireInRange(expirySeconds, 60, 2_592_000, "expirySeconds")
    }
}

@Serializable
data class CreateInvoiceResponse(
    val amountSat: Long?,
    val paymentHash: String,
    val serialized: String,
)

@Serializable data class CreateOffer(
    val description: String? = null,
    val amountSat: Long? = null,
) {
    init {
        requireMaxLength(description, 5000, "description")
    }
}

@Serializable data class DecodeInvoiceRequest(
    val invoice: String,
)

@Serializable data class DecodedInvoiceResponse(
    val amountSat: Long?,
    val description: String?,
)

@Serializable data class PayInvoiceRequest(
    val amountSat: Long? = null,
    val invoice: String,
    val exchangeRate: Double? = null,
    val exchangeRateCurrency: String? = null,
) {
    init {
        requireMaxLength(exchangeRateCurrency, 10, "exchangeRateCurrency")
    }
}

@Serializable
data class PaymentResponse(
    val recipientAmountSat: Long,
    val routingFeeSat: Long,
    val paymentId: String,
    val paymentHash: String,
    val paymentPreimage: String,
)

@Serializable
data class PayOfferRequest(
    val amountSat: Long? = null,
    val offer: String,
    val message: String? = null,
) {
    init {
        requireMaxLength(message, 5000, "message")
    }
}

@Serializable
data class PayOnchainRequest(
    val amountSat: Long,
    val address: String,
    val feerateSatByte: Long,
)

@Serializable
data class IncomingPayment(
    val type: String,
    val subType: String,
    val paymentHash: String,
    val preimage: String? = null,
    val externalId: String? = null,
    val description: String? = null,
    val invoice: String? = null,
    val isPaid: Boolean,
    val isExpired: Boolean? = null,
    val requestedSat: Long? = null,
    val receivedSat: Long,
    val fees: Long,
    val payerKey: String? = null,
    val expiresAt: Long? = null,
    val completedAt: Long? = null,
    val createdAt: Long,
)

@Serializable
data class OutgoingPayment(
    val type: String,
    val subType: String,
    val paymentId: String,
    val paymentHash: String? = null,
    val txId: String? = null,
    val preimage: String? = null,
    val isPaid: Boolean,
    val sent: Long,
    val fees: Long,
    val invoice: String? = null,
    val description: String? = null,
    val completedAt: Long? = null,
    val createdAt: Long,
)

@Serializable
data class CsvExport(
    val from: String,
    val to: String,
)
//endregion

//region Node Management
@Serializable
data class NodeInfo(
    val nodeId: String,
    val channels: List<Channel>,
    val chain: String,
    val blockHeight: Int?,
    val version: String,
    val lud16: String? = null,
)

@Serializable data class PhoenixBalance(
    val balanceSat: Long,
    val feeCreditSat: Long,
)

@Serializable
data class Channel(
    val state: String,
    val channelId: String? = null,
    val balanceSat: Long? = null,
    val inboundLiquiditySat: Long? = null,
    val capacitySat: Long? = null,
    val fundingTxId: String? = null,
)

@Serializable
data class CloseChannelRequest(
    val channelId: String,
    val address: String,
    val feerateSatByte: Long,
)

@Serializable
data class CloseChannelResponse(
    val txId: String,
)
//endregion
