export function getLatestInvoicePayment(invoice) {
  return invoice?.payments?.at(-1) ?? null;
}

export function getInvoicePaidAmountCents(invoice) {
  return (invoice?.payments ?? []).reduce(
    (paidAmountCents, invoicePayment) => paidAmountCents + invoicePayment.amountCents,
    0,
  );
}

export function isInvoiceOverpaid(invoice) {
  return getInvoicePaidAmountCents(invoice) > (invoice?.totalCents ?? 0);
}

export function hasUndoablePayment(invoice) {
  return (invoice?.payments ?? []).some((invoicePayment) => invoicePayment.canBeUndone);
}

export function hasLightningPayment(invoice) {
  return (invoice?.payments ?? []).some((invoicePayment) => !invoicePayment.canBeUndone);
}
