package pos.ambrosia.models

object AdminNotificationCategories {
    const val WALLET = "wallet"
    const val BACKUP = "backup"
}

object AdminNotificationStatuses {
    const val SUCCESS = "success"
    const val FAILED = "failed"
    const val WARNING = "warning"
}

object WalletAdminNotificationTypes {
    const val PAYMENT_SENT = "wallet.payment.sent"
    const val PAYMENT_FAILED = "wallet.payment.failed"
    const val PAYMENT_RECEIVED = "wallet.payment.received"
    const val INVOICE_PAID = "wallet.invoice.paid"
    const val INVOICE_PAID_TWICE = "wallet.invoice.paid_twice"
    const val CHANNEL_CLOSED = "wallet.channel.closed"
    const val FEE_BUMPED = "wallet.fee.bumped"
}

object BackupAdminNotificationTypes {
    const val AUTOMATIC_BACKUP_FAILED = "backup.automatic.failed"
    const val AUTOMATIC_BACKUP_LOW_DISK_SPACE = "backup.automatic.low_disk_space"
}
