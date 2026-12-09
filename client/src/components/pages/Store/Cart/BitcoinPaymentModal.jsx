import { useEffect, useRef, useState } from "react";

import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Spinner,
} from "@heroui/react";
import { AlertCircle, CheckCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { QRCode } from "react-qr-code";

import { CopyButton } from "@/components/shared/CopyButton";
import { usePaymentWebsocket } from "@/hooks/usePaymentWebsocket";

import { useBitcoinInvoice } from "./hooks/useBitcoinInvoice";

const INVOICE_COLUMN_WIDTH_CLASS_NAME = "w-full max-w-[min(240px,40dvh)] sm:max-w-[min(280px,45dvh)]";

export function BitcoinPaymentModal({
  isOpen,
  onClose,
  onComplete,
  onInvoiceReady,
  amountFiat,
  currencyAcronym = "usd",
  paymentId,
  invoiceDescription,
  displayTotal,
}) {
  const bitcoinTranslations = useTranslations("cart.paymentModal.bitcoin");
  const { setInvoiceHash, onPayment, connected } = usePaymentWebsocket();

  const [paymentReceived, setPaymentReceived] = useState(false);
  const [paymentAwaiting, setPaymentAwaiting] = useState(false);
  const [paymentCompletedAt, setPaymentCompletedAt] = useState(null);
  const [previousHash, setPreviousHash] = useState(null);
  const completedRef = useRef(false);

  const {
    invoice,
    satsAmount,
    loading,
    isSecretsLocked,
    generateInvoice,
    resetInvoiceState,
  } = useBitcoinInvoice({
    amountFiat: isOpen ? amountFiat : null,
    currencyAcronym,
    paymentId,
    invoiceDescription,
    autoGenerate: isOpen,
    onInvoiceReady,
  });

  const currentHash = invoice?.paymentHash;

  if (currentHash !== previousHash) {
    setPreviousHash(currentHash);
    setPaymentReceived(false);
    setPaymentCompletedAt(null);
    setPaymentAwaiting(!!currentHash);
  }

  useEffect(() => {
    completedRef.current = false;

    if (currentHash) {
      setInvoiceHash(currentHash);
      const off = onPayment((data) => {
        if (data.paymentHash === currentHash && !completedRef.current) {
          completedRef.current = true;
          setPaymentReceived(true);
          setPaymentAwaiting(false);
          setPaymentCompletedAt(Date.now());
          onComplete?.({ invoice, satoshis: satsAmount, paymentId, auto: true });
        }
      });

      return () => {
        setInvoiceHash(null);
        off?.();
      };
    }
  }, [currentHash, invoice, satsAmount, paymentId, onComplete, onPayment, setInvoiceHash]);

  const handleClose = () => {
    resetInvoiceState();
    onClose?.();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      size="lg"
      scrollBehavior="inside"
      backdrop="blur"
      classNames={{
        backdrop: "backdrop-blur-xs bg-white/10",
        wrapper: "items-start h-auto",
        base: "my-auto max-h-[90dvh] overflow-hidden",
      }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col">
          <span className="text-base font-semibold text-green-900">
            {bitcoinTranslations("title")}
          </span>
          {!paymentReceived && invoice?.serialized && (
            <span className="text-sm text-gray-600">
              {bitcoinTranslations("subtitle")}
            </span>
          )}
        </ModalHeader>
        <ModalBody className="space-y-4">
          {loading && !paymentReceived && (
            <div className="flex items-center justify-center py-6">
              <Spinner color="warning" label={bitcoinTranslations("generating")} />
            </div>
          )}

          {!loading && !paymentReceived && !invoice?.serialized && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <p className="text-sm">
                  {bitcoinTranslations(isSecretsLocked ? "secretsLockedError" : "serviceUnavailable")}
                </p>
              </div>
            </div>
          )}

          {!loading && !paymentReceived && invoice?.serialized && (
            <>
              <div className="flex flex-col space-y-4 justify-center items-center">
                <div className={`bg-white p-4 rounded-lg border ${INVOICE_COLUMN_WIDTH_CLASS_NAME} mx-auto`}>
                  <QRCode
                    value={invoice?.serialized || ""}
                    style={{ width: "100%", height: "auto", display: "block" }}
                  />
                </div>
                <div className={`flex items-center justify-between ${INVOICE_COLUMN_WIDTH_CLASS_NAME}`}>
                  <span className="text-sm text-gray-500 font-medium">
                    {bitcoinTranslations("invoice")}
                  </span>
                  <CopyButton
                    value={invoice.serialized}
                    label={bitcoinTranslations("copyButton")}
                    size="sm"
                  />
                </div>
                <div className={`bg-gray-100 rounded p-2 text-xs font-mono ${INVOICE_COLUMN_WIDTH_CLASS_NAME} truncate select-none`}>
                  {invoice.serialized}
                </div>
              </div>
              <div className="text-center">
                <p className="text-sm text-gray-600">{bitcoinTranslations("totalLabel")}</p>
                <p className="text-xl font-semibold text-green-900">
                  {displayTotal}
                </p>
                {satsAmount ? (
                  <p className="text-xs text-gray-500">{satsAmount} sats</p>
                ) : null}
              </div>
              {paymentAwaiting && (
                <div className="flex items-center justify-center space-x-2 text-sm text-forest">
                  <Spinner size="sm" color="success" />
                  <span>{bitcoinTranslations("waitingPayment")}</span>
                </div>
              )}
            </>
          )}

          {paymentReceived && (
            <div className="flex flex-col items-center justify-center py-8 space-y-4">
              <CheckCircle className="h-16 w-16 text-forest" />
              <div className="text-center space-y-1">
                <p className="text-xl font-semibold text-deep">
                  {bitcoinTranslations("confirmed")}
                </p>
                {paymentCompletedAt && (
                  <p className="text-sm text-gray-500">
                    {bitcoinTranslations("paidAt", { time: new Date(paymentCompletedAt).toLocaleTimeString() })}
                  </p>
                )}
              </div>
            </div>
          )}
        </ModalBody>
        <ModalFooter className="flex justify-between">
          <Button
            variant="bordered"
            type="button"
            className="px-6 py-2 border border-border text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            isDisabled={loading}
            onPress={handleClose}
          >
            {paymentReceived ? bitcoinTranslations("close") : bitcoinTranslations("cancel")}
          </Button>
          {!loading && !paymentReceived && !invoice?.serialized && (
            <Button color="danger" onPress={generateInvoice}>
              {bitcoinTranslations("retry")}
            </Button>
          )}
          {!loading && paymentAwaiting && !connected && (
            <Button
              color="primary"
              className="bg-green-800"
              onPress={() => {
                if (completedRef.current) return;
                completedRef.current = true;
                setPaymentReceived(true);
                setPaymentAwaiting(false);
                setPaymentCompletedAt(Date.now());
                onComplete?.({ invoice, satoshis: satsAmount, paymentId, auto: false });
              }}
            >
              {bitcoinTranslations("markAsPaid")}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
