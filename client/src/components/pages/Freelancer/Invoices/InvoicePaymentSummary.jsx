"use client";

import { Button } from "@heroui/react";
import { useTranslations } from "next-intl";

import { usePaymentMethodLabel } from "@/hooks/usePaymentMethodLabel";
import { RequirePermission } from "@/hooks/usePermission";

import { InvoiceDetailRow } from "./InvoiceDetailRow";
import { formatInvoiceDateTime } from "./invoiceFormatters";

export function InvoicePaymentSummary({ invoicePayment, onMarkAsUnpaid }) {
  const invoiceTranslations = useTranslations("freelanceInvoices");
  const { getPaymentMethodLabel } = usePaymentMethodLabel();

  if (!invoicePayment) return null;

  return (
    <div className="rounded-lg border border-gray-200 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-green-900">{invoiceTranslations("payment.title")}</p>
        {invoicePayment.canBeUndone && (
          <RequirePermission allOf={["invoices_pay"]}>
            <Button
              size="sm"
              variant="bordered"
              className="border border-border text-foreground hover:bg-muted transition-colors"
              onPress={onMarkAsUnpaid}
            >
              {invoiceTranslations("payment.undoButton")}
            </Button>
          </RequirePermission>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <InvoiceDetailRow
          label={invoiceTranslations("payment.method")}
          value={getPaymentMethodLabel(invoicePayment.paymentMethodName)}
        />
        <InvoiceDetailRow
          label={invoiceTranslations("payment.paidAt")}
          value={formatInvoiceDateTime(invoicePayment.paidAt)}
        />
        {invoicePayment.transactionId && (
          <InvoiceDetailRow
            label={invoiceTranslations("payment.reference")}
            value={invoicePayment.transactionId}
          />
        )}
      </div>
    </div>
  );
}
