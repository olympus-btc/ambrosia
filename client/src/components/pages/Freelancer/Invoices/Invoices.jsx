"use client";

import { useEffect, useState } from "react";

import { addToast, Button, Spinner } from "@heroui/react";
import { useTranslations } from "next-intl";

import { PageHeader } from "@/components/shared/PageHeader";
import { PermissionBlockedMessage } from "@/components/shared/PermissionBlockedMessage";
import { usePaymentWebsocket } from "@/hooks/usePaymentWebsocket";
import { RequirePermission } from "@/hooks/usePermission";

import {
  useCurrencies,
  useFreelanceClients,
  useFreelanceInvoices,
  usePayoutAccounts,
} from "../hooks";

import { GenerateInvoiceModal } from "./GenerateInvoiceModal";
import { InvoiceDetailModal } from "./InvoiceDetailModal";
import { hasLightningPayment } from "./invoicePayments";
import { InvoicesList } from "./InvoicesList";
import { MarkInvoicePaidModal } from "./MarkInvoicePaidModal";
import { UndoInvoicePaymentModal } from "./UndoInvoicePaymentModal";

export function Invoices() {
  const invoiceTranslations = useTranslations("freelanceInvoices");
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isMarkPaidModalOpen, setIsMarkPaidModalOpen] = useState(false);
  const [isUndoPaymentModalOpen, setIsUndoPaymentModalOpen] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const {
    invoices,
    selectedInvoice,
    loading,
    loadingInvoiceDetail,
    forbidden,
    fetchInvoiceDetail,
    refreshInvoice,
    createFreelanceInvoice,
    previewFreelanceInvoice,
    fetchInvoicePaymentMethods,
    registerManualPayment,
    undoManualPayment,
    clearSelectedInvoice,
  } = useFreelanceInvoices({ skipForbiddenRedirect: true });
  const { onPayment } = usePaymentWebsocket();
  const { clients } = useFreelanceClients({ skipForbiddenRedirect: true });
  const { currencies } = useCurrencies({ skipForbiddenRedirect: true });
  const { payoutAccounts } = usePayoutAccounts({ skipForbiddenRedirect: true });

  useEffect(() => onPayment(async ({ paymentHash }) => {
    const paidInvoice = invoices.find((invoice) => invoice.paymentHash && invoice.paymentHash === paymentHash);
    if (!paidInvoice) return;

    if (selectedInvoice?.id === paidInvoice.id) setIsMarkPaidModalOpen(false);
    try {
      await refreshInvoice(paidInvoice.id);
    } catch {
      return;
    }
  }), [invoices, onPayment, refreshInvoice, selectedInvoice?.id]);

  const handleViewInvoice = async (invoice) => {
    setIsDetailModalOpen(true);
    await fetchInvoiceDetail(invoice.id);
  };

  const handleCloseDetailModal = () => {
    setIsDetailModalOpen(false);
    clearSelectedInvoice();
  };

  const handleGenerateInvoice = async (invoiceRequest) => {
    try {
      const createdInvoice = await createFreelanceInvoice(invoiceRequest);
      addToast({ description: invoiceTranslations("toasts.createSuccess"), color: "success" });
      setIsDetailModalOpen(true);
      await fetchInvoiceDetail(createdInvoice.id);
    } catch (createInvoiceError) {
      addToast({
        title: invoiceTranslations("toasts.createErrorTitle"),
        description: invoiceTranslations("toasts.createErrorDescription"),
        color: "danger",
      });
      throw createInvoiceError;
    }
  };

  const handleOpenMarkPaidModal = async () => {
    try {
      setPaymentMethods(await fetchInvoicePaymentMethods());
      setIsMarkPaidModalOpen(true);
    } catch {
      addToast({
        title: invoiceTranslations("toasts.paymentMethodsErrorTitle"),
        description: invoiceTranslations("toasts.paymentMethodsErrorDescription"),
        color: "danger",
      });
    }
  };

  const handleMarkInvoicePaid = async (manualPaymentRequest) => {
    try {
      const paidInvoice = await registerManualPayment(selectedInvoice.id, manualPaymentRequest);
      const wasReceivedByLightningNode = hasLightningPayment(paidInvoice);
      addToast({
        description: invoiceTranslations(
          wasReceivedByLightningNode ? "toasts.lightningPaymentFound" : "toasts.markPaidSuccess",
        ),
        color: "success",
      });
      setIsMarkPaidModalOpen(false);
    } catch (markPaidError) {
      addToast({
        title: invoiceTranslations("toasts.markPaidErrorTitle"),
        description: invoiceTranslations("toasts.markPaidErrorDescription"),
        color: "danger",
      });
      throw markPaidError;
    }
  };

  const handleUndoInvoicePayment = async () => {
    try {
      await undoManualPayment(selectedInvoice.id);
      addToast({ description: invoiceTranslations("toasts.undoPaymentSuccess"), color: "success" });
      setIsUndoPaymentModalOpen(false);
    } catch (undoPaymentError) {
      addToast({
        title: invoiceTranslations("toasts.undoPaymentErrorTitle"),
        description: invoiceTranslations("toasts.undoPaymentErrorDescription"),
        color: "danger",
      });
      throw undoPaymentError;
    }
  };

  const handlePreviewInvoice = async (invoiceRequest) => {
    try {
      return await previewFreelanceInvoice(invoiceRequest);
    } catch (previewInvoiceError) {
      addToast({
        title: invoiceTranslations("toasts.previewErrorTitle"),
        description: invoiceTranslations("toasts.previewErrorDescription"),
        color: "danger",
      });
      throw previewInvoiceError;
    }
  };

  if (forbidden) {
    return (
      <>
        <PageHeader title={invoiceTranslations("title")} subtitle={invoiceTranslations("subtitle")} />
        <PermissionBlockedMessage
          title={invoiceTranslations("permissionBlocked.title")}
          subtitle={invoiceTranslations("permissionBlocked.subtitle")}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={invoiceTranslations("title")}
        subtitle={invoiceTranslations("subtitle")}
        actions={(
          <RequirePermission allOf={["invoices_create", "clients_read"]}>
            <Button
              color="primary"
              className="bg-green-800"
              onPress={() => setIsGenerateModalOpen(true)}
              isDisabled={clients.length === 0}
            >
              {invoiceTranslations("generateInvoice")}
            </Button>
          </RequirePermission>
        )}
      />

      <div className="bg-white rounded-lg shadow-lg p-4 lg:p-8 overflow-x-auto">
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        ) : (
          <InvoicesList invoices={invoices} onViewInvoice={handleViewInvoice} />
        )}
      </div>

      <InvoiceDetailModal
        invoice={selectedInvoice}
        isLoading={loadingInvoiceDetail}
        isOpen={isDetailModalOpen}
        onClose={handleCloseDetailModal}
        onMarkAsPaid={handleOpenMarkPaidModal}
        onUndoPayment={() => setIsUndoPaymentModalOpen(true)}
      />

      <MarkInvoicePaidModal
        invoice={selectedInvoice}
        paymentMethods={paymentMethods}
        isOpen={isMarkPaidModalOpen}
        onClose={() => setIsMarkPaidModalOpen(false)}
        onConfirm={handleMarkInvoicePaid}
      />

      <UndoInvoicePaymentModal
        invoice={selectedInvoice}
        isOpen={isUndoPaymentModalOpen}
        onClose={() => setIsUndoPaymentModalOpen(false)}
        onConfirm={handleUndoInvoicePayment}
      />

      <GenerateInvoiceModal
        clients={clients}
        currencies={currencies}
        isOpen={isGenerateModalOpen}
        onClose={() => setIsGenerateModalOpen(false)}
        onPreview={handlePreviewInvoice}
        onSubmit={handleGenerateInvoice}
        payoutAccounts={payoutAccounts}
      />
    </>
  );
}
