"use client";
import { useMemo, useState } from "react";

import {
  Button,
  Card,
  CardBody,
  Checkbox,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  NumberInput,
} from "@heroui/react";
import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import { usePrinters } from "@/components/pages/Store/hooks/usePrinter";
import { RefreshButton } from "@/components/shared/RefreshButton";
import { toNumberInputValue } from "@/components/utils/numberParsers";
import { useTurn } from "@/hooks/turn/useTurn";
import { usePaymentMethodLabel } from "@/hooks/usePaymentMethodLabel";

export function CloseTurnModal({
  isOpen,
  onClose,
  onConfirm,
  shiftData,
  formatCurrency,
  confirmLoading = false,
}) {
  const [finalAmount, setFinalAmount] = useState(0);
  const [shouldPrintShiftReport, setShouldPrintShiftReport] = useState(true);
  const reportsTranslations = useTranslations("reports");
  const shiftTranslations = useTranslations("shifts");
  const { getPaymentMethodLabel } = usePaymentMethodLabel();

  const {
    totalBalance,
    totalTips,
    cashTotal,
    refundedCashTotal,
    totalTickets,
    byPaymentMethod,
    ticketsLoading,
    breakdownLoading,
    metricsRefreshFailed,
    refreshShiftTickets,
  } = useTurn();

  const { printerConfigs, loadingConfigs } = usePrinters();

  const hasCustomerPrinter = useMemo(() => {
    if (!Array.isArray(printerConfigs)) return false;
    return printerConfigs.some(
      (config) => config?.printerType === "CUSTOMER" && config?.enabled !== false,
    );
  }, [printerConfigs]);

  const shiftPeriod = shiftData
    ? `${shiftData.shiftDate} ${shiftData.startTime}`
    : "—";

  const initialAmount = shiftData?.initialAmount ?? 0;
  const expectedTotal = initialAmount + cashTotal - refundedCashTotal;
  const difference = Math.round((finalAmount - expectedTotal) * 100) / 100;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      backdrop="blur"
      size="md"
      scrollBehavior="inside"
      shouldBlockScroll={false}
      classNames={{
        backdrop: "backdrop-blur-xs bg-white/10",
        wrapper: "items-start h-auto",
        base: "my-auto max-h-[90dvh] overflow-hidden",
      }}
    >
      <ModalContent>
        <ModalHeader>
          <div className="flex items-center space-x-2">
            <span>{reportsTranslations("close.modalTitle")}</span>
          </div>
        </ModalHeader>
        <ModalBody>
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-5 h-5 text-orange-600" />
              <span className="text-deep font-medium">{reportsTranslations("close.modalQuestion")}</span>
            </div>

            {metricsRefreshFailed && (
              <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-warning-200 bg-warning-50 p-3 text-warning-800">
                <div className="flex items-start gap-2 text-sm">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" />
                  <span>{shiftTranslations("metricsMayBeOutdated")}</span>
                </div>
                <RefreshButton
                  size="sm"
                  showLabelOnMobile
                  aria-label={shiftTranslations("retryMetrics")}
                  title={shiftTranslations("retryMetrics")}
                  isLoading={ticketsLoading}
                  onPress={refreshShiftTickets}
                >
                  {shiftTranslations("retryMetrics")}
                </RefreshButton>
              </div>
            )}

            <NumberInput
              label={shiftTranslations("finalAmount")}
              startContent={<span className="text-default-400 text-small">$</span>}
              minValue={0}
              value={finalAmount}
              onValueChange={(value) => setFinalAmount(value ?? 0)}
              onChange={(finalAmountChange) => setFinalAmount(toNumberInputValue(finalAmountChange))}
              step={0.10}
              classNames={{ inputWrapper: "shadow-none" }}
            />

            {!ticketsLoading && !breakdownLoading && (
              <Card className="border">
                <CardBody className="p-3 space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-default-500">{shiftTranslations("initialAmountLabel")}</span>
                    <span>{formatCurrency(initialAmount)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-default-500">{shiftTranslations("totalSales")}</span>
                    <span>+ {formatCurrency(totalBalance)}</span>
                  </div>
                  {totalTips > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-default-500">{shiftTranslations("totalTips")}</span>
                      <span className="text-green-700 font-medium">{formatCurrency(totalTips)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-default-500">{shiftTranslations("cashSales")}</span>
                    <span>+ {formatCurrency(cashTotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-default-500">{shiftTranslations("cashRefunds")}</span>
                    <span>- {formatCurrency(refundedCashTotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold border-t border-default-200 pt-1 mt-1">
                    <span>{shiftTranslations("expectedTotal")}</span>
                    <span>{formatCurrency(expectedTotal)}</span>
                  </div>
                  <div className={`flex justify-between text-sm font-bold pt-1 ${difference < 0 ? "text-red-600" : difference > 0 ? "text-orange-500" : "text-green-600"}`}>
                    <span>{shiftTranslations("difference")}</span>
                    <span>{difference >= 0 ? "+" : ""}{formatCurrency(difference)}</span>
                  </div>
                </CardBody>
              </Card>
            )}

            <Card className="border">
              <CardBody className="p-3 space-y-2">
                <p className="text-sm font-semibold text-deep">{shiftTranslations("cortezTitle")}</p>
                <div className="flex justify-between text-sm text-forest">
                  <span>{shiftTranslations("shiftPeriod")}</span>
                  <span className="font-mono text-xs">{shiftPeriod}</span>
                </div>
                {ticketsLoading ? (
                  <p className="text-xs text-default-400">{reportsTranslations("close.confirming")}</p>
                ) : (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-forest">{shiftTranslations("totalSales")}</span>
                      <span className="font-bold text-green-700">
                        {formatCurrency(totalBalance)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-forest">{shiftTranslations("totalTips")}</span>
                      <span className="font-semibold text-green-700">
                        {formatCurrency(totalTips)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-forest">{shiftTranslations("totalTickets")}</span>
                      <span className="font-semibold">{totalTickets}</span>
                    </div>
                    {byPaymentMethod.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-default-100">
                        <p className="text-xs text-default-500">{shiftTranslations("byPaymentMethod")}</p>
                        {byPaymentMethod.map(({ name, total }) => (
                          <div key={name} className="flex justify-between text-xs">
                            <span className="text-default-600">{getPaymentMethodLabel(name)}</span>
                            <span>{formatCurrency(total)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {!loadingConfigs && hasCustomerPrinter && (
                  <Checkbox
                    size="sm"
                    isSelected={shouldPrintShiftReport}
                    onValueChange={setShouldPrintShiftReport}
                  >
                    {shiftTranslations("printCorteZOnClose")}
                  </Checkbox>
                )}
              </CardBody>
            </Card>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button
            className="px-6 py-2 border border-border text-foreground hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            variant="bordered"
            type="button"
            onPress={onClose}
          >
            {reportsTranslations("close.cancel")}
          </Button>
          <Button
            variant="solid"
            color="danger"
            onPress={() => onConfirm(finalAmount, difference, shouldPrintShiftReport && hasCustomerPrinter)}
            isDisabled={confirmLoading}
            isLoading={confirmLoading}
          >
            {confirmLoading ? reportsTranslations("close.confirming") : reportsTranslations("close.confirm")}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
