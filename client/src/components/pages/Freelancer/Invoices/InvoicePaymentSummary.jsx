"use client";

import { Button } from "@heroui/react";
import { useTranslations } from "next-intl";

import { WarningNotice } from "@/components/shared/WarningNotice";
import { usePaymentMethodLabel } from "@/hooks/usePaymentMethodLabel";
import { RequirePermission } from "@/hooks/usePermission";

import { InvoiceDetailRow } from "./InvoiceDetailRow";
import { formatInvoiceAmount, formatInvoiceDateTime } from "./invoiceFormatters";
import { getInvoicePaidAmountCents, hasUndoablePayment, isInvoiceOverpaid } from "./invoicePayments";

function InvoicePaymentRows({ invoicePayment, currencyAcronym, showAmount }) {
  const invoiceTranslations = useTranslations("freelanceInvoices");
  const { getPaymentMethodLabel } = usePaymentMethodLabel();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <InvoiceDetailRow
        label={invoiceTranslations("payment.method")}
        value={getPaymentMethodLabel(invoicePayment.paymentMethodName)}
      />
      <InvoiceDetailRow
        label={invoiceTranslations("payment.paidAt")}
        value={formatInvoiceDateTime(invoicePayment.paidAt)}
      />
      {showAmount && (
        <InvoiceDetailRow
          label={invoiceTranslations("amount")}
          value={formatInvoiceAmount(invoicePayment.amountCents, currencyAcronym)}
        />
      )}
      {invoicePayment.transactionId && (
        <InvoiceDetailRow
          label={invoiceTranslations("payment.reference")}
          value={invoicePayment.transactionId}
        />
      )}
    </div>
  );
}

export function InvoicePaymentSummary({ invoice, onUndoPayment }) {
  const invoiceTranslations = useTranslations("freelanceInvoices");
  const invoicePayments = invoice?.payments ?? [];

  if (invoicePayments.length === 0) return null;

  const hasSeveralPayments = invoicePayments.length > 1;

  return (
    <div className="rounded-lg border border-gray-200 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-green-900">
          {invoiceTranslations(hasSeveralPayments ? "payment.severalTitle" : "payment.title")}
        </p>
        {hasUndoablePayment(invoice) && (
          <RequirePermission allOf={["invoices_pay"]}>
            <Button
              size="sm"
              variant="bordered"
              className="border border-border text-foreground hover:bg-muted transition-colors"
              onPress={onUndoPayment}
            >
              {invoiceTranslations("payment.undoButton")}
            </Button>
          </RequirePermission>
        )}
      </div>
      {isInvoiceOverpaid(invoice) && (
        <WarningNotice
          message={invoiceTranslations("payment.overpaidWarning", {
            paidAmount: formatInvoiceAmount(getInvoicePaidAmountCents(invoice), invoice.currencyAcronym),
            totalAmount: formatInvoiceAmount(invoice.totalCents, invoice.currencyAcronym),
          })}
        />
      )}
      <div className="divide-y divide-gray-200">
        {invoicePayments.map((invoicePayment) => (
          <div key={invoicePayment.id} className="py-3 first:pt-0 last:pb-0">
            <InvoicePaymentRows
              invoicePayment={invoicePayment}
              currencyAcronym={invoice.currencyAcronym}
              showAmount={hasSeveralPayments}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
