export const LIGHTNING_INVOICE_EXPIRY_DAYS_OPTIONS = [1, 3, 7, 14, 30];
export const DEFAULT_LIGHTNING_INVOICE_EXPIRY_DAYS = 7;

const LONG_LIGHTNING_INVOICE_EXPIRY_DAYS = 14;
const MILLISECONDS_PER_DAY = 86_400_000;
const SETTLED_INVOICE_STATUSES = ["paid", "cancelled"];

export function getConfiguredLightningInvoiceExpiryDays(businessConfig) {
  return businessConfig?.lightningInvoiceExpiryDays ?? DEFAULT_LIGHTNING_INVOICE_EXPIRY_DAYS;
}

export function isLongLightningInvoiceExpiry(expiryDays) {
  return expiryDays >= LONG_LIGHTNING_INVOICE_EXPIRY_DAYS;
}

export function calculateLightningInvoiceExpiresAt(expiryDays, generatedAt = Date.now()) {
  return generatedAt + expiryDays * MILLISECONDS_PER_DAY;
}

export function formatLightningInvoiceExpiryDays(expiryDays, { singleDayUnit, multipleDaysUnit }) {
  return `${expiryDays} ${expiryDays === 1 ? singleDayUnit : multipleDaysUnit}`;
}

export function formatLightningInvoiceExpiresAt(expiresAt) {
  if (!expiresAt) return "";

  return new Date(expiresAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function isLightningInvoiceExpired(invoice, currentTimestamp = Date.now()) {
  if (!invoice?.lightningInvoiceExpiresAt) return false;
  if (SETTLED_INVOICE_STATUSES.includes(invoice.status)) return false;

  return invoice.lightningInvoiceExpiresAt <= currentTimestamp;
}
