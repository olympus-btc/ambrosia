package pos.ambrosia.models

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import pos.ambrosia.utils.LightningInvoiceDescription
import pos.ambrosia.utils.LightningInvoiceExpiry
import pos.ambrosia.utils.requireMaxLength
import java.time.Instant

object AdminNotificationLiveEventTypes {
    const val ADMIN_NOTIFICATION = "admin_notification"
    const val CONNECTED = "connected"
}

@Serializable data class AuthRequest(
    val name: String,
    val pin: String,
) {
    init {
        requireMaxLength(name, 255, "name")
    }
}

@Serializable
data class AuthResponse(
    val id: String,
    val name: String,
    val refreshToken: String? = null,
    val role: String,
    val roleId: String? = null,
    val isAdmin: Boolean,
    val email: String? = null,
    val phone: String? = null,
)

@Serializable data class TokenResponse(
    val accessToken: String,
    val refreshToken: String,
)

@Serializable
data class UserResponse(
    val userId: String,
    val name: String,
    val email: String? = null,
    val phone: String? = null,
    val role: String,
    val roleId: String? = null,
    val isAdmin: Boolean,
)

@Serializable
data class LoginResponse(
    val message: String,
    val user: UserResponse,
    val perms: List<Permission>,
)

@Serializable data class UserMeResponse(
    val user: UserResponse,
    val perms: List<Permission>,
)

@Serializable data class Message(
    val message: String,
)

@Serializable
data class WalletErrorResponse(
    val message: String,
    val code: String,
    val source: String,
    val category: String = "unknown",
)

@Serializable
data class WalletAuthResponse(
    val message: String,
    val walletTokenExpiresAt: Long,
)

@Serializable
data class UpdateNwcUriRequest(
    val nwcUri: String,
)

@Serializable
data class UpdatePhoenixdRemoteRequest(
    val phoenixdRemote: Boolean,
    val phoenixdUrl: String? = null,
    val phoenixdPassword: String? = null,
)

@Serializable
data class TestPhoenixdConnectionRequest(
    val phoenixdUrl: String,
    val phoenixdPassword: String,
)

@Serializable
data class PhoenixdRemoteStatusResponse(
    val phoenixdRemote: Boolean,
)

@Serializable
data class RestartCapabilitiesResponse(
    val serverRestartSupported: Boolean,
    val phoenixdRestartSupported: Boolean,
)

@Serializable
data class SecretsStatusResponse(
    val encryptionActive: Boolean,
    val locked: Boolean,
)

@Serializable
data class UnlockSecretsRequest(
    val unlockPassword: String,
)

@Serializable
data class ActivateSecretsEncryptionRequest(
    val unlockPassword: String,
)

@Serializable
data class User(
    val id: String? = null,
    val name: String,
    val pin: String,
    val refreshToken: String? = null,
    val role: String? = null,
    val roleId: String? = null,
    val email: String? = null,
    val phone: String? = null,
    val isAdmin: Boolean? = false,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(email, 255, "email")
        requireMaxLength(phone, 50, "phone")
    }
}

@Serializable
data class CreateUserRequest(
    val user: User,
    val currentUserPin: String,
)

@Serializable
data class CurrentUserPinRequest(
    val currentUserPin: String,
)

@Serializable
data class UserIdentity(
    val id: String,
    val name: String,
    val role: String? = null,
)

@Serializable
data class UpdateUserRequest(
    val name: String? = null,
    val pin: String? = null,
    val refreshToken: String? = null,
    val roleId: String? = null,
    val email: String? = null,
    val phone: String? = null,
    val currentUserPin: String? = null,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(email, 255, "email")
        requireMaxLength(phone, 50, "phone")
    }
}

@Serializable
data class Role(
    val id: String? = null,
    val role: String,
    val password: String? = null,
    val isAdmin: Boolean? = false,
) {
    init {
        requireMaxLength(role, 255, "role")
    }
}

@Serializable
data class UpsertRoleRequest(
    val role: String,
    val password: String? = null,
    val isAdmin: Boolean? = false,
    val permissions: List<String>? = null,
    val currentUserPin: String? = null,
) {
    init {
        requireMaxLength(role, 255, "role")
    }
}

@Serializable data class Space(
    val id: String? = null,
    val name: String,
) {
    init {
        requireMaxLength(name, 255, "name")
    }
}

@Serializable
data class Table(
    val id: String? = null,
    val name: String,
    val status: String? = null,
    val spaceId: String,
    val orderId: String? = null,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(status, 20, "status")
    }
}

@Serializable
data class Dish(
    val id: String? = null,
    val name: String,
    val price: Double,
    val categoryId: String,
) {
    init {
        requireMaxLength(name, 255, "name")
    }
}

@Serializable
data class Ingredient(
    val id: String? = null,
    val name: String,
    val categoryId: String,
    val quantity: Double,
    val unit: String,
    val lowStockThreshold: Double,
    val costPerUnit: Double,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(unit, 20, "unit")
    }
}

@Serializable
data class Supplier(
    val id: String? = null,
    val name: String,
    val contact: String,
    val phone: String,
    val email: String,
    val address: String,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(contact, 255, "contact")
        requireMaxLength(phone, 50, "phone")
        requireMaxLength(email, 255, "email")
        requireMaxLength(address, 500, "address")
    }
}

@Serializable
data class Order(
    val id: String? = null,
    val userId: String,
    val tableId: String? = null,
    val status: String,
    val total: Double,
    val discountAmount: Double = 0.0,
    val tipAmount: Double = 0.0,
    val createdAt: String,
)

@Serializable
data class OrderItem(
    val productName: String,
    val quantity: Int,
    val priceAtOrder: Int,
)

@Serializable
data class OrderWithPayment(
    val id: String,
    val userId: String,
    val userName: String? = null,
    val tableId: String? = null,
    val status: String,
    val total: Double,
    val discountAmount: Double = 0.0,
    val tipAmount: Double = 0.0,
    val createdAt: String,
    val paymentMethod: String? = null,
    val paymentMethodIds: List<String> = emptyList(),
    val satoshiAmount: Long? = null,
    val exchangeRateAtPayment: Double? = null,
    val exchangeRateCurrency: String? = null,
    val fiatAmountAtPayment: Double? = null,
    val lightningFeeSat: Long? = null,
    val paymentHash: String? = null,
    val transactionId: String? = null,
    val items: List<OrderItem> = emptyList(),
    val refund: StoreRefund? = null,
)

data class OrderWithPaymentFilters(
    val startDate: String? = null,
    val endDate: String? = null,
    val status: String? = null,
    val userId: String? = null,
    val paymentMethod: String? = null,
    val minTotal: Double? = null,
    val maxTotal: Double? = null,
    val sortBy: String? = null,
    val sortOrder: String? = null,
)

@Serializable
data class OrderDish(
    val id: String? = null,
    val orderId: String,
    val dishId: String,
    val priceAtOrder: Double,
    val notes: String? = null,
    val status: String,
    val shouldPrepare: Boolean,
) {
    init {
        requireMaxLength(notes, 500, "notes")
    }
}

@Serializable
data class AddOrderDishRequest(
    val dishId: String,
    val priceAtOrder: Double,
    val notes: String? = null,
) {
    init {
        requireMaxLength(notes, 500, "notes")
    }
}

@Serializable
data class Payment(
    val id: String? = null,
    val methodId: String,
    val currencyId: String,
    val transactionId: String? = null,
    val amount: Double,
)

@Serializable data class PaymentMethod(
    val id: String? = null,
    val name: String,
)

@Serializable
data class Ticket(
    val id: String? = null,
    val orderId: String,
    val userId: String,
    val ticketDate: String,
    val status: Int,
    val totalAmount: Double,
    val notes: String,
    val tipAmount: Double = 0.0,
) {
    init {
        requireMaxLength(notes, 5000, "notes")
    }
}

@Serializable data class Currency(
    val id: String? = null,
    val acronym: String,
    val name: String? = null,
    val symbol: String? = null,
    val countryName: String? = null,
    val countryCode: String? = null,
)

@Serializable
data class BaseCurrencyResponse(
    val currencyId: String? = null,
    val id: String? = null,
    val acronym: String? = null,
    val name: String? = null,
    val symbol: String? = null,
    val countryName: String? = null,
    val countryCode: String? = null,
)

@Serializable data class TicketPayment(
    val paymentId: String,
    val ticketId: String,
)

@Serializable
data class Shift(
    val id: String? = null,
    val userId: String,
    val shiftDate: String,
    val startTime: String,
    val endTime: String? = null,
    val notes: String,
    val initialAmount: Double = 0.0,
    val finalAmount: Double? = null,
    val difference: Double? = null,
) {
    init {
        requireMaxLength(notes, 255, "notes")
    }
}

@Serializable
data class CloseShiftRequest(
    val finalAmount: Double? = null,
    val difference: Double? = null,
)

@Serializable
data class ShiftSummary(
    val id: String,
    val userId: String,
    val userName: String,
    val shiftDate: String,
    val startTime: String,
    val endTime: String?,
    val initialAmount: Double,
    val finalAmount: Double?,
    val difference: Double?,
)

@Serializable
data class ShiftPaymentMethodTotal(
    val name: String,
    val total: Double,
)

@Serializable
data class ShiftsReport(
    val shifts: List<ShiftSummary>,
    val totalInitialAmount: Double,
    val totalFinalAmount: Double,
    val totalExpectedAmount: Double,
    val totalDifference: Double,
    val byPaymentMethod: List<ShiftPaymentMethodTotal>,
)

@Serializable
data class ShiftBreakdown(
    val shiftId: String,
    val initialAmount: Double,
    val finalAmount: Double?,
    val difference: Double?,
    val totalSales: Double,
    val totalTips: Double,
    val cashSales: Double,
    val cashRefunds: Double,
    val expectedTotal: Double,
    val totalTickets: Int,
    val byPaymentMethod: List<ShiftPaymentMethodTotal>,
)

@Serializable data class RolePassword(
    val password: String,
)

@Serializable
data class WalletPasswordChangeRequest(
    val currentPassword: String,
    val newPassword: String,
)

@Serializable
data class Permission(
    val id: String? = null,
    val name: String,
    val description: String? = null,
    val enabled: Boolean = true,
    val adminOnly: Boolean = false,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(description, 5000, "description")
    }
}

@Serializable
data class AdminNotification(
    val id: String,
    val category: String,
    val type: String,
    val title: String,
    val body: String,
    val actorUserId: String? = null,
    val actorUserName: String? = null,
    val actorRole: String? = null,
    val status: String? = null,
    val occurredAt: String,
    val createdAt: String,
    val readAt: String? = null,
    val metadataJson: String? = null,
)

@Serializable
data class AdminNotificationLiveEvent(
    val type: String = AdminNotificationLiveEventTypes.ADMIN_NOTIFICATION,
    val notification: AdminNotification,
)

@Serializable
data class AdminNotificationCountResponse(
    val updated: Int? = null,
    val deleted: Int? = null,
)

@Serializable
data class AdminNotificationMutationResponse(
    val id: String,
    val read: Boolean? = null,
    val deleted: Boolean? = null,
)

data class AdminNotificationEvent(
    val category: String,
    val type: String,
    val title: String,
    val body: String,
    val actorUserId: String? = null,
    val actorUserName: String? = null,
    val actorRole: String? = null,
    val status: String? = null,
    val occurredAt: String = Instant.now().toString(),
    val dedupeKey: String? = null,
    val metadataJson: String? = null,
)

@Serializable
data class AdminNotificationPreferences(
    val category: String,
    val inAppEnabled: Boolean = true,
    val pushEnabled: Boolean = true,
)

@Serializable
data class AdminNotificationPreferenceUpdateRequest(
    val category: String,
    val inAppEnabled: Boolean = true,
    val pushEnabled: Boolean = true,
) {
    init {
        requireMaxLength(category, 50, "category")
    }
}

@Serializable
data class AdminNotificationPreferencesResponse(
    val adminUserId: String,
    val category: String,
    val inAppEnabled: Boolean,
    val pushEnabled: Boolean,
    val createdAt: String,
    val updatedAt: String,
)

@Serializable
data class WebPushKeys(
    val p256dh: String,
    val auth: String,
) {
    init {
        requireMaxLength(p256dh, 255, "p256dh")
        requireMaxLength(auth, 255, "auth")
    }
}

@Serializable
data class WebPushSubscriptionRequest(
    val endpoint: String,
    val keys: WebPushKeys,
    val userAgent: String? = null,
) {
    init {
        requireMaxLength(endpoint, 2048, "endpoint")
        requireMaxLength(userAgent, 1000, "userAgent")
    }
}

@Serializable
data class WebPushUnsubscribeRequest(
    val endpoint: String,
) {
    init {
        requireMaxLength(endpoint, 2048, "endpoint")
    }
}

@Serializable
data class WebPushSubscriptionResponse(
    val id: String,
    val endpoint: String,
    val userAgent: String? = null,
    val createdAt: String,
    val updatedAt: String,
    val revokedAt: String? = null,
)

@Serializable
data class VapidPublicKeyResponse(
    val publicKey: String,
)

@Serializable data class RolePermissionsUpdateRequest(
    val permissions: List<String>,
    val currentUserPin: String? = null,
)

@Serializable data class RolePermissionsUpdateResult(
    val roleId: String,
    val assigned: Int,
)

enum class PrinterType {
    KITCHEN,
    CUSTOMER,
    BAR,
}

@Serializable
enum class CashDrawerPin {
    PIN_2,
    PIN_5,
}

@Serializable
data class PrinterConfig(
    val id: String,
    val printerType: PrinterType,
    val printerName: String,
    val templateName: String? = null,
    val isDefault: Boolean = false,
    val enabled: Boolean = true,
    val createdAt: String? = null,
    val cashDrawerEnabled: Boolean = false,
    val cashDrawerPin: CashDrawerPin = CashDrawerPin.PIN_2,
    val cashDrawerPaymentMethodIds: List<String> = emptyList(),
    val openCashDrawerOnRefund: Boolean = true,
    val openCashDrawerOnShiftOpen: Boolean = true,
    val openCashDrawerOnShiftClose: Boolean = true,
)

@Serializable
data class PrinterConfigCreateRequest(
    val printerType: PrinterType,
    val printerName: String,
    val templateName: String? = null,
    val isDefault: Boolean = false,
    val enabled: Boolean = true,
    val cashDrawerEnabled: Boolean = false,
    val cashDrawerPin: CashDrawerPin = CashDrawerPin.PIN_2,
    val cashDrawerPaymentMethodIds: List<String> = emptyList(),
    val openCashDrawerOnRefund: Boolean = true,
    val openCashDrawerOnShiftOpen: Boolean = true,
    val openCashDrawerOnShiftClose: Boolean = true,
) {
    init {
        requireMaxLength(printerName, 255, "printerName")
        requireMaxLength(templateName, 255, "templateName")
    }
}

@Serializable
data class PrinterConfigUpdateRequest(
    val printerType: PrinterType? = null,
    val printerName: String? = null,
    val templateName: String? = null,
    val isDefault: Boolean? = null,
    val enabled: Boolean? = null,
    val cashDrawerEnabled: Boolean? = null,
    val cashDrawerPin: CashDrawerPin? = null,
    val cashDrawerPaymentMethodIds: List<String>? = null,
    val openCashDrawerOnRefund: Boolean? = null,
    val openCashDrawerOnShiftOpen: Boolean? = null,
    val openCashDrawerOnShiftClose: Boolean? = null,
) {
    init {
        requireMaxLength(printerName, 255, "printerName")
        requireMaxLength(templateName, 255, "templateName")
    }
}

@Serializable
data class OpenCashDrawerRequest(
    val printerId: String? = null,
)

@Serializable data class SetPrinterRequest(
    val printerType: PrinterType,
    val printerName: String,
) {
    init {
        requireMaxLength(printerName, 255, "printerName")
    }
}

@Serializable
data class Config(
    val id: Int = 1,
    val businessType: String = "restaurant",
    val businessName: String,
    val businessProfession: String? = null,
    val businessAddress: String?,
    val businessPhone: String?,
    val businessEmail: String?,
    val businessTaxId: String?,
    val businessLogoUrl: String?,
    val businessTypeConfirmed: Boolean = false,
    val timezone: String = "America/Mexico_City",
    val tipsEnabled: Boolean = true,
    val tipPercentages: String = "10,15,20",
    val customTipDefaultType: String = "percentage",
    val priceStep: Double = 0.01,
    val dailySessionResetHour: Int = 6,
    val lightningInvoiceExpiryDays: Int = LightningInvoiceExpiry.DEFAULT_DAYS,
    val lightningInvoiceDescriptionTemplate: String = LightningInvoiceDescription.DEFAULT_TEMPLATE,
    val lightningInvoiceDescriptionDateFormat: TicketDateFormat = TicketDateFormat.DAY_MONTH_YEAR,
) {
    init {
        requireMaxLength(businessType, 20, "businessType")
        requireMaxLength(businessName, 255, "businessName")
        requireMaxLength(businessProfession, 255, "businessProfession")
        requireMaxLength(businessAddress, 2000, "businessAddress")
        requireMaxLength(businessPhone, 50, "businessPhone")
        requireMaxLength(businessEmail, 255, "businessEmail")
        requireMaxLength(businessTaxId, 100, "businessTaxId")
        requireMaxLength(businessLogoUrl, 2048, "businessLogoUrl")
        requireMaxLength(timezone, 50, "timezone")
        requireMaxLength(tipPercentages, 50, "tipPercentages")
        requireMaxLength(
            lightningInvoiceDescriptionTemplate,
            LightningInvoiceDescription.MAX_TEMPLATE_LENGTH,
            "lightningInvoiceDescriptionTemplate",
        )
    }
}

@Serializable
data class PublicConfig(
    val businessType: String,
    val businessName: String,
    val businessLogoUrl: String?,
)

@Serializable
data class FreelanceClient(
    val id: String,
    val name: String,
    val currencyId: String,
    val hourlyRateCents: Int,
    val billingCycle: String,
    val paymentMethod: String,
    val paymentMethods: List<String> = listOf(paymentMethod),
    val payoutAccountId: String? = null,
    val lightningInvoiceDescriptionTemplate: String? = null,
    val isDeleted: Boolean = false,
    val createdAt: String,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(billingCycle, 20, "billingCycle")
        requireMaxLength(paymentMethod, 20, "paymentMethod")
        requireMaxLength(
            lightningInvoiceDescriptionTemplate,
            LightningInvoiceDescription.MAX_TEMPLATE_LENGTH,
            "lightningInvoiceDescriptionTemplate",
        )
    }
}

@Serializable
data class FreelanceClientUpsert(
    val name: String,
    val currencyId: String,
    val hourlyRateCents: Int,
    val billingCycle: String,
    val paymentMethod: String? = null,
    val paymentMethods: List<String> = emptyList(),
    val payoutAccountId: String? = null,
    val lightningInvoiceDescriptionTemplate: String? = null,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(billingCycle, 20, "billingCycle")
        requireMaxLength(paymentMethod, 20, "paymentMethod")
        requireMaxLength(
            lightningInvoiceDescriptionTemplate,
            LightningInvoiceDescription.MAX_TEMPLATE_LENGTH,
            "lightningInvoiceDescriptionTemplate",
        )
    }
}

@Serializable
data class FreelanceProject(
    val id: String,
    val clientId: String,
    val name: String,
    val status: String,
    val hourlyRateCents: Int? = null,
    val isBillable: Boolean = true,
    val isDeleted: Boolean = false,
    val createdAt: String,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(status, 20, "status")
    }
}

@Serializable
data class FreelanceProjectUpsert(
    val name: String,
    val status: String = "pending",
    val hourlyRateCents: Int? = null,
    val isBillable: Boolean = true,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(status, 20, "status")
    }
}

@Serializable
data class FreelanceTask(
    val id: String,
    val name: String,
    val isBillable: Boolean = true,
    val isDeleted: Boolean = false,
    val createdAt: String,
) {
    init {
        requireMaxLength(name, 255, "name")
    }
}

@Serializable
data class FreelanceTaskUpsert(
    val name: String,
    val isBillable: Boolean = true,
) {
    init {
        requireMaxLength(name, 255, "name")
    }
}

@Serializable
data class PayoutAccount(
    val id: String,
    val type: String,
    val accountHolder: String? = null,
    val bankName: String? = null,
    val accountNumber: String? = null,
    val currencyId: String? = null,
    val swift: String? = null,
    val iban: String? = null,
    val clabe: String? = null,
    val lightningAddress: String? = null,
    val isDeleted: Boolean = false,
    val createdAt: String,
) {
    init {
        requireMaxLength(type, 20, "type")
        requireMaxLength(accountHolder, 255, "accountHolder")
        requireMaxLength(bankName, 255, "bankName")
        requireMaxLength(accountNumber, 50, "accountNumber")
        requireMaxLength(swift, 15, "swift")
        requireMaxLength(iban, 40, "iban")
        requireMaxLength(clabe, 20, "clabe")
        requireMaxLength(lightningAddress, 255, "lightningAddress")
    }
}

@Serializable
data class PayoutAccountUpsert(
    val type: String,
    val accountHolder: String? = null,
    val bankName: String? = null,
    val accountNumber: String? = null,
    val currencyId: String? = null,
    val swift: String? = null,
    val iban: String? = null,
    val clabe: String? = null,
    val lightningAddress: String? = null,
) {
    init {
        requireMaxLength(type, 20, "type")
        requireMaxLength(accountHolder, 255, "accountHolder")
        requireMaxLength(bankName, 255, "bankName")
        requireMaxLength(accountNumber, 50, "accountNumber")
        requireMaxLength(swift, 15, "swift")
        requireMaxLength(iban, 40, "iban")
        requireMaxLength(clabe, 20, "clabe")
        requireMaxLength(lightningAddress, 255, "lightningAddress")
    }
}

@Serializable
data class CreateFreelanceInvoiceRequest(
    val clientId: String,
    val periodStart: String,
    val periodEnd: String,
    val payoutAccountId: String? = null,
    val exchangeRate: Double? = null,
    val exchangeRateCurrency: String? = null,
    val lightningInvoiceExpiryDays: Int? = null,
    val lightningInvoiceDescription: String? = null,
) {
    init {
        requireMaxLength(exchangeRateCurrency, 10, "exchangeRateCurrency")
        requireMaxLength(lightningInvoiceDescription, LightningInvoiceDescription.MAX_DESCRIPTION_LENGTH, "lightningInvoiceDescription")
    }
}

@Serializable
data class PayFreelanceInvoiceRequest(
    val amountCents: Int? = null,
    val transactionId: String? = null,
)

@Serializable
data class RegisterManualInvoicePaymentRequest(
    val paymentMethodId: String,
    val transactionId: String? = null,
) {
    init {
        requireMaxLength(transactionId, MAX_TRANSACTION_ID_LENGTH, "transactionId")
    }

    companion object {
        const val MAX_TRANSACTION_ID_LENGTH = 255
    }
}

@Serializable
data class FreelanceInvoicePaymentResponse(
    val id: String,
    val paymentMethodName: String,
    val transactionId: String? = null,
    val amountCents: Int,
    val paidAt: String,
    val canBeUndone: Boolean,
)

@Serializable
data class FreelanceInvoicePreviewLineItemResponse(
    val projectId: String,
    val projectName: String,
    val taskId: String,
    val taskName: String,
    val quantityMinutes: Int,
    val rateCents: Int,
    val amountCents: Int,
)

@Serializable
data class FreelanceInvoicePreviewResponse(
    val clientId: String,
    val clientName: String,
    val currencyId: String,
    val currencyAcronym: String,
    val periodStart: String,
    val periodEnd: String,
    val totalCents: Int,
    val payoutSnapshot: String? = null,
    val paymentMethod: String,
    val lightningInvoiceDescription: String? = null,
    val lineItems: List<FreelanceInvoicePreviewLineItemResponse> = emptyList(),
)

@Serializable
data class FreelanceInvoiceLineItemResponse(
    val id: String,
    val projectId: String,
    val projectName: String,
    val taskId: String,
    val taskName: String,
    val quantityMinutes: Int,
    val rateCents: Int,
    val amountCents: Int,
    val createdAt: String,
)

@Serializable
data class FreelanceInvoiceResponse(
    val id: String,
    val invoiceYear: Int,
    val invoiceNumber: String,
    val clientId: String,
    val clientName: String,
    val status: String,
    val currencyId: String,
    val currencyAcronym: String,
    val periodStart: String,
    val periodEnd: String,
    val totalCents: Int,
    val payoutSnapshot: String? = null,
    val paymentMethod: String,
    val paymentHash: String? = null,
    val bolt11: String? = null,
    val lightningInvoiceExpiresAt: Long? = null,
    val payments: List<FreelanceInvoicePaymentResponse> = emptyList(),
    val createdAt: String,
    val lineItems: List<FreelanceInvoiceLineItemResponse> = emptyList(),
)

@Serializable
data class FreelanceInvoicePayoutSnapshot(
    val id: String,
    val type: String,
    val accountHolder: String? = null,
    val bankName: String? = null,
    val accountNumber: String? = null,
    val currencyId: String? = null,
    val swift: String? = null,
    val iban: String? = null,
    val clabe: String? = null,
    val lightningAddress: String? = null,
)

@Serializable
data class ProductOptionValue(
    val id: String? = null,
    val optionTypeId: String? = null,
    val value: String,
    val displayOrder: Int = 0,
)

@Serializable
data class ProductOptionType(
    val id: String? = null,
    val productId: String? = null,
    val name: String,
    val displayOrder: Int = 0,
    val values: List<ProductOptionValue> = emptyList(),
)

@Serializable
data class ProductVariant(
    val id: String? = null,
    val productId: String? = null,
    val SKU: String? = null,
    val priceCents: Int,
    val costCents: Int? = null,
    val quantity: Int = 0,
    val isActive: Boolean = true,
    val imageUrl: String? = null,
    val optionValueIds: List<String> = emptyList(),
)

@Serializable
data class UpsertVariantRequest(
    val SKU: String? = null,
    val priceCents: Int,
    val costCents: Int? = null,
    val quantity: Int = 0,
    val isActive: Boolean = true,
    val imageUrl: String? = null,
    val optionValueIds: List<String> = emptyList(),
)

@Serializable
data class UpsertOptionTypeRequest(
    val name: String,
    val displayOrder: Int = 0,
    val values: List<UpsertOptionValueRequest> = emptyList(),
)

@Serializable
data class UpsertOptionValueRequest(
    val value: String,
    val displayOrder: Int = 0,
)

@Serializable
data class BundleComponent(
    val componentId: String,
    val variantId: String? = null,
    val quantity: Int,
)

@Serializable
data class Product(
    val id: String? = null,
    val SKU: String? = null,
    val name: String,
    val description: String? = null,
    val imageUrl: String? = null,
    val priceCents: Int = 0,
    val maxPriceCents: Int = 0,
    val quantity: Int = 0,
    val minStockThreshold: Int = 0,
    val maxStockThreshold: Int = 0,
    val hasVariants: Boolean = false,
    val categoryIds: List<String> = emptyList(),
    val options: List<ProductOptionType> = emptyList(),
    val variants: List<ProductVariant> = emptyList(),
    val costCents: Int = 0,
    val isBundle: Boolean = false,
    val bundleComponents: List<BundleComponent> = emptyList(),
    val bundleCostCents: Int = 0,
    val trackStock: Boolean = true,
)

@Serializable
data class ProductStockAdjustment(
    val productId: String,
    val variantId: String? = null,
    val quantity: Int,
)

@Serializable
data class StoreRefund(
    val id: String,
    val orderId: String,
    val refundInvoice: String,
    val satoshiAmount: Long,
    val refundedAt: String,
)

@Serializable
data class RefundRequest(
    val invoice: String = "",
)

@Serializable data class CategoryItem(
    val id: String? = null,
    val name: String,
) {
    init {
        requireMaxLength(name, 255, "name")
    }
}

@Serializable data class CategoryUpsert(
    val name: String,
    val type: String? = null,
) {
    init {
        requireMaxLength(name, 255, "name")
        requireMaxLength(type, 20, "type")
    }
}

@Serializable
data class InitialSetupRequest(
    val businessType: String? = null,
    val userName: String? = null,
    val userPassword: String? = null,
    val userPin: String? = null,
    val businessName: String? = null,
    val businessProfession: String? = null,
    val businessAddress: String? = null,
    val businessPhone: String? = null,
    val businessEmail: String? = null,
    val businessRFC: String? = null,
    val businessTaxId: String? = null,
    val businessCurrency: String? = null,
    val timezone: String? = null,
    val businessLogo: String? = null,
    val businessLogoUrl: String? = null,
    val nwcUri: String? = null,
    val phoenixdRemote: Boolean? = null,
    val phoenixdUrl: String? = null,
    val phoenixdPassword: String? = null,
) {
    init {
        requireMaxLength(businessType, 20, "businessType")
        requireMaxLength(userName, 255, "userName")
        requireMaxLength(businessName, 255, "businessName")
        requireMaxLength(businessProfession, 255, "businessProfession")
        requireMaxLength(businessAddress, 2000, "businessAddress")
        requireMaxLength(businessPhone, 50, "businessPhone")
        requireMaxLength(businessEmail, 255, "businessEmail")
        requireMaxLength(businessRFC, 20, "businessRFC")
        requireMaxLength(businessTaxId, 100, "businessTaxId")
        requireMaxLength(businessCurrency, 3, "businessCurrency")
        requireMaxLength(timezone, 50, "timezone")
        requireMaxLength(businessLogoUrl, 2048, "businessLogoUrl")
    }
}

@Serializable
data class InitialSetupResponse(
    val message: String,
    val userId: String,
    val roleId: String,
    val nwcSaved: Boolean = false,
    val phoenixdRemoteSaved: Boolean = false,
)

@Serializable
data class InitialSetupStatus(
    val initialized: Boolean,
    val needsBusinessType: Boolean = false,
)

@Serializable
data class BackupUploadResponse(
    val message: String,
    val businessName: String,
    val includesPhoenixdData: Boolean,
)

@Serializable
data class SetBaseCurrencyRequest(
    val acronym: String,
)

@Serializable
data class CreateStoreOrderItemRequest(
    val productId: String,
    val variantId: String? = null,
    val quantity: Int,
)

@Serializable
data class CreateStoreOrderRequest(
    val items: List<CreateStoreOrderItemRequest>,
)

@Serializable
data class StoreCheckoutItem(
    val productId: String,
    val variantId: String? = null,
    val quantity: Int,
    val priceAtOrder: Int,
)

@Serializable
data class StoreCheckoutRequest(
    val userId: String,
    val items: List<StoreCheckoutItem>,
    val paymentMethodId: String,
    val currencyId: String,
    val amount: Double,
    val transactionId: String? = null,
    val ticketNotes: String = "",
    val satoshiAmount: Long? = null,
    val exchangeRateAtPayment: Double? = null,
    val paymentHash: String? = null,
    val exchangeRateCurrency: String? = null,
    val fiatAmountAtPayment: Double? = null,
    val discountAmount: Double = 0.0,
    val tipAmount: Double = 0.0,
) {
    init {
        requireMaxLength(ticketNotes, 5000, "ticketNotes")
        requireMaxLength(exchangeRateCurrency, 10, "exchangeRateCurrency")
    }
}

@Serializable
data class StoreCheckoutResponse(
    val orderId: String,
    val ticketId: String,
    val paymentId: String,
)

@Serializable
data class ProductSaleItem(
    val orderId: String,
    val productName: String,
    val variantId: String? = null,
    val quantity: Int,
    val priceAtOrder: Int,
    val userName: String,
    val paymentMethod: String,
    val saleDate: String,
    val satoshiAmount: Long? = null,
    val exchangeRateAtPayment: Double? = null,
    val exchangeRateCurrency: String? = null,
    val fiatAmountAtPayment: Double? = null,
    val lightningFeeSat: Long? = null,
    val paymentId: String? = null,
    val discountAmount: Double = 0.0,
    val refunded: Boolean = false,
    val transactionId: String? = null,
)

@Serializable
data class ProductSalesReport(
    val totalRevenueCents: Long,
    val totalItemsSold: Int,
    val sales: List<ProductSaleItem>,
    val totalBtcSatoshis: Long = 0L,
    val totalLightningFeeSat: Long = 0L,
    val totalRefundedCents: Long = 0L,
    val totalRefundedSatoshis: Long = 0L,
    val refundCount: Int = 0,
)

@Serializable
data class OutgoingPaymentWithRate(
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
    val exchangeRateAtPayment: Double? = null,
    val exchangeRateCurrency: String? = null,
    val fiatAmountAtPayment: Double? = null,
    val refunded: Boolean,
)

data class WalletInvoiceRate(
    val paymentHash: String,
    val satoshiAmount: Long?,
    val exchangeRate: Double,
    val exchangeRateCurrency: String,
    val fiatAmount: Double?,
)

data class PaymentBitcoinData(
    val exchangeRateAtPayment: Double,
    val exchangeRateCurrency: String?,
    val fiatAmountAtPayment: Double?,
)

@Serializable
data class IncomingPaymentWithRate(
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
    val exchangeRateAtPayment: Double? = null,
    val exchangeRateCurrency: String? = null,
    val fiatAmountAtPayment: Double? = null,
    val refunded: Boolean,
)

@Serializable
data class CreateTimeEntryRequest(
    val projectId: String,
    val taskId: String? = null,
    val taskName: String? = null,
    val entryDate: String,
    val startTime: String? = null,
    val endTime: String? = null,
    val description: String? = null,
    val durationMinutes: Int,
) {
    init {
        requireMaxLength(taskName, 255, "taskName")
        requireMaxLength(description, 1000, "description")
    }
}

@Serializable
data class UpdateTimeEntryRequest(
    val projectId: String,
    val taskId: String? = null,
    val taskName: String? = null,
    val entryDate: String,
    val startTime: String? = null,
    val endTime: String? = null,
    val description: String? = null,
    val durationMinutes: Int,
) {
    init {
        requireMaxLength(taskName, 255, "taskName")
        requireMaxLength(description, 1000, "description")
    }
}

@Serializable
data class TimeEntryResponse(
    val id: String,
    val projectId: String,
    val projectName: String,
    val taskId: String,
    val taskName: String,
    val isBillable: Boolean,
    val clientId: String,
    val clientName: String,
    val currencyId: String,
    val currencyAcronym: String,
    val entryDate: String,
    val startTime: String?,
    val endTime: String?,
    val description: String?,
    val durationMinutes: Int,
    val invoiceId: String?,
    val isLocked: Boolean,
    val createdAt: String,
)

@Serializable
data class FreelanceReportTaskGroup(
    val taskId: String,
    val taskName: String,
    val durationMinutes: Int,
    val amountCents: Int,
)

@Serializable
data class FreelanceReportProjectGroup(
    val projectId: String,
    val projectName: String,
    val clientId: String,
    val clientName: String,
    val durationMinutes: Int,
    val amountCents: Int,
    val tasks: List<FreelanceReportTaskGroup>,
)

@Serializable
data class FreelanceReportCurrencyGroup(
    val currencyId: String,
    val currencyAcronym: String,
    val totalDurationMinutes: Int,
    val totalAmountCents: Int,
    val projects: List<FreelanceReportProjectGroup>,
)

@Serializable
data class FreelanceReportResponse(
    val from: String,
    val to: String,
    val currencies: List<FreelanceReportCurrencyGroup>,
)

@Serializable
data class BackupManifest(
    val appVersion: String,
    val schemaInstalledRank: Int?,
    val exportedAt: String = Instant.now().toString(),
    val businessName: String,
    val secret: String,
    val totalUncompressedBytes: Long? = null,
    val includesPhoenixdData: Boolean = false,
)

@Serializable
data class BackupProgressUpdate(
    val phase: String,
    val bytesProcessed: Long,
    val totalBytes: Long? = null,
)

object BackupProgressPhase {
    const val PREPARING = "preparing"
    const val WRITING = "writing"
    const val UPLOADING = "uploading"
    const val EXTRACTING = "extracting"
}

@Serializable
data class BackupAutomationStatus(
    val enabled: Boolean,
    val cadenceDays: Int,
    val lastSuccessfulBackupAt: Long?,
    val lastAttemptAt: Long?,
    val lastFailureReason: String?,
)

@Serializable
data class UpdateBackupAutomationRequest(
    val enabled: Boolean,
    val cadenceDays: Int,
    val rolePassword: String,
)
