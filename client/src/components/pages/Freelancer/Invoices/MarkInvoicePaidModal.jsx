"use client";

import { useEffect, useRef, useState } from "react";

import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Select, SelectItem } from "@heroui/react";
import { useTranslations } from "next-intl";

import { WarningNotice } from "@/components/shared/WarningNotice";
import { usePaymentMethodLabel } from "@/hooks/usePaymentMethodLabel";
import { buildRequiredFieldErrorMessage } from "@/lib/requiredFieldErrorMessage";

import { formatInvoiceAmount } from "./invoiceFormatters";
import { isLightningInvoiceExpired } from "./lightningInvoiceExpiry";

const MAX_PAYMENT_REFERENCE_LENGTH = 255;

export function MarkInvoicePaidModal({ invoice, paymentMethods, isOpen, onClose, onConfirm }) {
  const invoiceTranslations = useTranslations("freelanceInvoices");
  const { getPaymentMethodLabel } = usePaymentMethodLabel();
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;

    setSelectedPaymentMethodId("");
    setPaymentReference("");
  }, [isOpen]);

  const isLightningInvoiceStillPayable = Boolean(invoice?.bolt11) && !isLightningInvoiceExpired(invoice);

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    if (isSubmittingRef.current || !selectedPaymentMethodId) return;

    isSubmittingRef.current = true;
    try {
      setIsSubmitting(true);
      await onConfirm({
        paymentMethodId: selectedPaymentMethodId,
        transactionId: paymentReference.trim() || null,
      });
    } catch {
      return;
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(nextOpenState) => {
        if (!nextOpenState) onClose();
      }}
      placement="center"
      backdrop="blur"
      classNames={{
        backdrop: "backdrop-blur-xs bg-white/10",
      }}
    >
      <ModalContent>
        <ModalHeader>{invoiceTranslations("markPaid.title")}</ModalHeader>
        <ModalBody>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <p className="text-sm text-gray-600">
              {invoiceTranslations("markPaid.description", {
                invoiceNumber: invoice?.invoiceNumber ?? "",
                total: formatInvoiceAmount(invoice?.totalCents, invoice?.currencyAcronym),
              })}
            </p>
            <Select
              label={invoiceTranslations("markPaid.methodLabel")}
              isRequired
              errorMessage={buildRequiredFieldErrorMessage(invoiceTranslations("markPaid.methodRequired"))}
              selectedKeys={selectedPaymentMethodId ? [selectedPaymentMethodId] : []}
              onSelectionChange={(selectedPaymentMethodKeys) => {
                setSelectedPaymentMethodId(Array.from(selectedPaymentMethodKeys)[0] || "");
              }}
            >
              {paymentMethods.map((paymentMethod) => (
                <SelectItem key={paymentMethod.id}>{getPaymentMethodLabel(paymentMethod.name)}</SelectItem>
              ))}
            </Select>
            <Input
              label={invoiceTranslations("markPaid.referenceLabel")}
              description={invoiceTranslations("markPaid.referenceHelp")}
              maxLength={MAX_PAYMENT_REFERENCE_LENGTH}
              value={paymentReference}
              onValueChange={setPaymentReference}
            />
            {isLightningInvoiceStillPayable && (
              <WarningNotice message={invoiceTranslations("markPaid.lightningStillPayableWarning")} />
            )}
            <ModalFooter className="flex justify-between p-0 my-4">
              <Button
                variant="bordered"
                type="button"
                className="px-6 py-2 border border-border text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                onPress={onClose}
                isDisabled={isSubmitting}
              >
                {invoiceTranslations("markPaid.cancelButton")}
              </Button>
              <Button
                color="primary"
                className="bg-green-800"
                type="submit"
                isDisabled={isSubmitting}
                isLoading={isSubmitting}
              >
                {invoiceTranslations("markPaid.confirmButton")}
              </Button>
            </ModalFooter>
          </form>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
