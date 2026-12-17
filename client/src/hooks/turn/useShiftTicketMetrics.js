"use client";
import { useCallback, useEffect, useRef, useState } from "react";

import { getOpenShiftBreakdown } from "@/services/shiftsService";

export function useShiftTicketMetrics(openShiftData) {
  const [totalBalance, setTotalBalance] = useState(0);
  const [totalTips, setTotalTips] = useState(0);
  const [cashTotal, setCashTotal] = useState(0);
  const [refundedCashTotal, setRefundedCashTotal] = useState(0);
  const [totalTickets, setTotalTickets] = useState(0);
  const [byPaymentMethod, setByPaymentMethod] = useState([]);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const latestMetricsRequestIdRef = useRef(0);

  const fetchShiftMetrics = useCallback(async () => {
    if (!openShiftData?.shiftDate || !openShiftData?.startTime) return;

    const metricsRequestId = latestMetricsRequestIdRef.current + 1;
    latestMetricsRequestIdRef.current = metricsRequestId;
    setMetricsLoading(true);
    try {
      const openShiftBreakdown = await getOpenShiftBreakdown();
      if (metricsRequestId !== latestMetricsRequestIdRef.current) return;

      setTotalBalance(openShiftBreakdown?.totalSales ?? 0);
      setTotalTips(openShiftBreakdown?.totalTips ?? 0);
      setCashTotal(openShiftBreakdown?.cashSales ?? 0);
      setRefundedCashTotal(openShiftBreakdown?.cashRefunds ?? 0);
      setTotalTickets(openShiftBreakdown?.totalTickets ?? 0);
      setByPaymentMethod(openShiftBreakdown?.byPaymentMethod ?? []);
    } catch {
    } finally {
      if (metricsRequestId === latestMetricsRequestIdRef.current) {
        setMetricsLoading(false);
      }
    }
  }, [openShiftData?.shiftDate, openShiftData?.startTime]);

  useEffect(() => {
    fetchShiftMetrics();
  }, [fetchShiftMetrics]);

  const reset = useCallback(() => {
    latestMetricsRequestIdRef.current += 1;
    setTotalBalance(0);
    setTotalTips(0);
    setCashTotal(0);
    setRefundedCashTotal(0);
    setTotalTickets(0);
    setByPaymentMethod([]);
    setMetricsLoading(false);
  }, []);

  return {
    totalBalance,
    totalTips,
    cashTotal,
    refundedCashTotal,
    totalTickets,
    byPaymentMethod,
    ticketsLoading: metricsLoading,
    breakdownLoading: metricsLoading,
    refresh: fetchShiftMetrics,
    reset,
  };
}
