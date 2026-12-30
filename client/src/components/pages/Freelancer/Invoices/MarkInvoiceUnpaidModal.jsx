"use client";

import { useRef, useState } from "react";

import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { useTranslations } from "next-intl";

export function MarkInvoiceUnpaidModal({ invoice, isOpen, onClose, onConfirm }) {
  const invoiceTranslations = useTranslations("freelanceInvoices");
  const [isMarkingUnpaid, setIsMarkingUnpaid] = useState(false);
  const isMarkingUnpaidRef = useRef(false);

  const handleConfirmMarkUnpaid = async () => {
    if (isMarkingUnpaidRef.current) return;

    isMarkingUnpaidRef.current = true;
    try {
      setIsMarkingUnpaid(true);
      await onConfirm();
    } catch {
      return;
    } finally {
      isMarkingUnpaidRef.current = false;
      setIsMarkingUnpaid(false);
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
          <p>{invoiceTranslations("undoPayment.description", { invoiceNumber: invoice?.invoiceNumber ?? "" })}</p>
        </ModalBody>
        <ModalFooter>
          <Button
            variant="bordered"
            type="button"
            className="px-6 py-2 border border-border text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            onPress={onClose}
            isDisabled={isMarkingUnpaid}
          >
            {invoiceTranslations("undoPayment.cancelButton")}
          </Button>
          <Button
            color="danger"
            onPress={handleConfirmMarkUnpaid}
            isDisabled={isMarkingUnpaid}
            isLoading={isMarkingUnpaid}
          >
            {invoiceTranslations("undoPayment.confirmButton")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
