"use client";

import { useRef, useState } from "react";

import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useTranslations } from "next-intl";

import { hasLightningPayment } from "./invoicePayments";

export function UndoInvoicePaymentModal({ invoice, isOpen, onClose, onConfirm }) {
  const invoiceTranslations = useTranslations("freelanceInvoices");
  const descriptionKey = hasLightningPayment(invoice) ? "undoPayment.keepsLightningDescription" : "undoPayment.description";
  const [isUndoing, setIsUndoing] = useState(false);
  const isUndoingRef = useRef(false);

  const handleConfirmUndoPayment = async () => {
    if (isUndoingRef.current) return;

    isUndoingRef.current = true;
    try {
      setIsUndoing(true);
      await onConfirm();
    } catch {
      return;
    } finally {
      isUndoingRef.current = false;
      setIsUndoing(false);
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
        <ModalHeader>{invoiceTranslations("undoPayment.title")}</ModalHeader>
        <ModalBody>
          <p>{invoiceTranslations(descriptionKey, { invoiceNumber: invoice?.invoiceNumber ?? "" })}</p>
        </ModalBody>
        <ModalFooter>
          <Button
            variant="bordered"
            type="button"
            className="px-6 py-2 border border-border text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            onPress={onClose}
            isDisabled={isUndoing}
          >
            {invoiceTranslations("undoPayment.cancelButton")}
          </Button>
          <Button
            color="danger"
            onPress={handleConfirmUndoPayment}
            isDisabled={isUndoing}
            isLoading={isUndoing}
          >
            {invoiceTranslations("undoPayment.confirmButton")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
