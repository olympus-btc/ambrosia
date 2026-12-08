package pos.ambrosia.utils

object LightningInvoiceExpiry {
    const val DEFAULT_DAYS = 7
    val ALLOWED_DAYS = setOf(1, 3, 7, 14, 30)
    private const val SECONDS_PER_DAY = 86_400L

    fun isAllowed(expiryDays: Int): Boolean = expiryDays in ALLOWED_DAYS

    fun toSeconds(expiryDays: Int): Long = expiryDays * SECONDS_PER_DAY
}
