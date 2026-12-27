"use client";
import { useEffect, useState } from "react";

import { Button, Card, CardBody, addToast } from "@heroui/react";
import { AlertCircle, Clock, RefreshCw, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { useCurrency } from "@/components/hooks/useCurrency";
import { CloseTurnModal } from "@/components/turn/CloseTurnModal";
import { useTurn } from "@/hooks/turn/useTurn";
import { useCashDrawer } from "@/hooks/useCashDrawer";
import { RequirePermission } from "@/hooks/usePermission";
import { useShiftReportLabels } from "@/hooks/useShiftReportLabels";
import { printShiftReport } from "@/services/shiftsService";

const PANEL_UNMOUNT_DELAY_MS = 200;

export function ShiftWidget() {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isPanelMounted, setIsPanelMounted] = useState(false);
  const [isPanelVisible, setIsPanelVisible] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closingTurn, setClosingTurn] = useState(false);

  const shiftTranslations = useTranslations("shifts");
  const {
    openTurn,
    openShiftData,
    closeShift,
    totalBalance,
    totalTickets,
    ticketsLoading,
    metricsRefreshFailed,
    refreshShiftTickets,
  } = useTurn();
  const { formatAmount } = useCurrency();
  const { openCashDrawer, openCashDrawerForShiftClose } = useCashDrawer();
  const [openingCashDrawer, setOpeningCashDrawer] = useState(false);
  const shiftReportLabels = useShiftReportLabels();

  useEffect(() => {
    let mountFrame, visibilityFrame, unmountTimer;

    if (isExpanded) {
      mountFrame = requestAnimationFrame(() => {
        setIsPanelMounted(true);
        visibilityFrame = requestAnimationFrame(() => setIsPanelVisible(true));
      });
    } else {
      visibilityFrame = requestAnimationFrame(() => setIsPanelVisible(false));
      unmountTimer = setTimeout(() => setIsPanelMounted(false), PANEL_UNMOUNT_DELAY_MS);
    }

    return () => {
      cancelAnimationFrame(mountFrame);
      cancelAnimationFrame(visibilityFrame);
      clearTimeout(unmountTimer);
    };
  }, [isExpanded]);

  if (openTurn === null) return null;

  const formatCurrency = (amount) => formatAmount(Math.round(amount * 100));

  const printClosedShiftReport = async (closedShiftId) => {
    try {
      await printShiftReport(closedShiftId, shiftReportLabels);
      addToast({ color: "success", description: shiftTranslations("printCorteZSuccess") });
    } catch (printShiftReportError) {
      console.error("Error printing shift report:", printShiftReportError);
      addToast({ color: "warning", description: shiftTranslations("printCorteZError") });
    }
  };

  const handleConfirmClose = async (finalAmount, difference, shouldPrintShiftReport) => {
    if (closingTurn) return;
    setClosingTurn(true);
    const closingShiftId = openTurn;
    try {
      await closeShift(finalAmount, difference);
      addToast({ color: "success", description: shiftTranslations("closeShiftSuccess") });
      setShowCloseModal(false);
      setIsExpanded(false);
      if (shouldPrintShiftReport) {
        await printClosedShiftReport(closingShiftId);
      }
    } catch (closeShiftError) {
      addToast({
        color: "danger",
        description: closeShiftError?.responseMessage || closeShiftError?.message || shiftTranslations("closeShiftError"),
      });
    } finally {
      setClosingTurn(false);
    }
  };

  const handleOpenCashDrawer = async () => {
    if (openingCashDrawer) return;
    setOpeningCashDrawer(true);
    try {
      await openCashDrawer();
      addToast({ color: "success", description: shiftTranslations("openCashDrawerSuccess") });
    } catch {
      addToast({ color: "danger", description: shiftTranslations("openCashDrawerError") });
    } finally {
      setOpeningCashDrawer(false);
    }
  };

  const handleStartClose = () => {
    setShowCloseModal(true);
    openCashDrawerForShiftClose(openTurn);
  };

  return (
    <div className="fixed bottom-20 right-4 z-40 md:bottom-6 md:right-6">
      {isPanelMounted && (
        <div
          className={`absolute bottom-16 right-0 w-[calc(100vw-2rem)] max-w-72 transition-all duration-150 ${
            isPanelVisible
              ? "opacity-100 translate-y-0 scale-100 ease-out"
              : "opacity-0 translate-y-2 scale-95 ease-in"
          }`}
        >
          <Card shadow="lg" className="rounded-lg">
            <CardBody className="p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-deep">{shiftTranslations("shiftActive")}</span>
                <button
                  onClick={() => setIsExpanded(false)}
                  className="text-default-400 hover:text-default-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-default-500 font-mono">
                {shiftTranslations("shiftOpenedAt")}: {openShiftData?.shiftDate} {openShiftData?.startTime}
              </p>

              <div className="space-y-1 border-t border-default-100 pt-2">
                <div className="flex justify-between text-sm">
                  <span className="text-default-500">{shiftTranslations("totalSales")}</span>
                  <span className="font-semibold text-green-700">
                    {ticketsLoading ? "…" : formatCurrency(totalBalance)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-default-500">{shiftTranslations("totalTickets")}</span>
                  <span className="font-semibold">
                    {ticketsLoading ? "…" : totalTickets}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-default-500">{shiftTranslations("initialAmountLabel")}</span>
                  <span>{formatCurrency(openShiftData?.initialAmount ?? 0)}</span>
                </div>
              </div>

              {metricsRefreshFailed && (
                <div className="flex items-start justify-between gap-2 rounded-md border border-warning-300 bg-warning-50 p-2 text-warning-800">
                  <div className="flex items-start gap-2 text-xs">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{shiftTranslations("metricsMayBeOutdated")}</span>
                  </div>
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    aria-label={shiftTranslations("retryMetrics")}
                    title={shiftTranslations("retryMetrics")}
                    isLoading={ticketsLoading}
                    onPress={refreshShiftTickets}
                  >
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                </div>
              )}

              <RequirePermission allOf={["cash_drawer_open"]}>
                <Button
                  variant="bordered"
                  className="border border-border text-foreground hover:bg-muted transition-colors"
                  onPress={handleOpenCashDrawer}
                  isLoading={openingCashDrawer}
                >
                  {shiftTranslations("openCashDrawer")}
                </Button>
              </RequirePermission>

              <Button
                color="danger"
                onPress={handleStartClose}
              >
                {shiftTranslations("closeShiftButton")}
              </Button>
            </CardBody>
          </Card>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center gap-2 px-4 py-2 rounded-full bg-white text-gray-800 shadow-lg hover:bg-gray-50 transition-colors text-sm font-medium cursor-pointer"
      >
        <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
        {shiftTranslations("shiftActive")}
        <Clock className="w-4 h-4" />
      </button>

      <CloseTurnModal
        isOpen={showCloseModal}
        onClose={() => setShowCloseModal(false)}
        onConfirm={handleConfirmClose}
        shiftData={openShiftData}
        formatCurrency={formatCurrency}
        confirmLoading={closingTurn}
      />
    </div>
  );
}
