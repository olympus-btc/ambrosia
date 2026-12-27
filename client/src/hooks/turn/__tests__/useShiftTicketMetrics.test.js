import { act, renderHook, waitFor } from "@testing-library/react";

jest.mock("@/services/shiftsService", () => ({
  getOpenShiftBreakdown: jest.fn(),
}));

import { getOpenShiftBreakdown } from "@/services/shiftsService";

import { useShiftTicketMetrics } from "../useShiftTicketMetrics";

const OPEN_SHIFT_DATA = { shiftDate: "2026-03-04", startTime: "08:00:00" };
const OPEN_SHIFT_BREAKDOWN = {
  totalSales: 125.5,
  totalTips: 8.5,
  cashSales: 75,
  cashRefunds: 10,
  totalTickets: 3,
  byPaymentMethod: [
    { name: "Cash", total: 75 },
    { name: "Card", total: 50.5 },
  ],
};

function createDeferredPromise() {
  let resolvePromise;
  const promise = new Promise((resolve) => {
    resolvePromise = resolve;
  });
  return { promise, resolvePromise };
}

beforeEach(() => {
  jest.clearAllMocks();
  getOpenShiftBreakdown.mockResolvedValue(OPEN_SHIFT_BREAKDOWN);
});

describe("useShiftTicketMetrics", () => {
  it("returns zeroed metrics and skips the request without an open shift", () => {
    const { result } = renderHook(() => useShiftTicketMetrics(null));

    expect(result.current).toMatchObject({
      totalBalance: 0,
      totalTips: 0,
      cashTotal: 0,
      refundedCashTotal: 0,
      totalTickets: 0,
      byPaymentMethod: [],
      metricsRefreshFailed: false,
      ticketsLoading: false,
      breakdownLoading: false,
    });
    expect(getOpenShiftBreakdown).not.toHaveBeenCalled();
  });

  it("maps the server breakdown into the hook's metrics", async () => {
    const { result } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    await waitFor(() => expect(result.current.ticketsLoading).toBe(false));

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({
      totalBalance: 125.5,
      totalTips: 8.5,
      cashTotal: 75,
      refundedCashTotal: 10,
      totalTickets: 3,
      byPaymentMethod: OPEN_SHIFT_BREAKDOWN.byPaymentMethod,
      breakdownLoading: false,
    });
  });

  it("sets both loading aliases while the breakdown request is pending", async () => {
    const pendingBreakdown = createDeferredPromise();
    getOpenShiftBreakdown.mockReturnValueOnce(pendingBreakdown.promise);

    const { result } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    expect(result.current.ticketsLoading).toBe(true);
    expect(result.current.breakdownLoading).toBe(true);

    await act(async () => {
      pendingBreakdown.resolvePromise(OPEN_SHIFT_BREAKDOWN);
      await pendingBreakdown.promise;
    });

    expect(result.current.ticketsLoading).toBe(false);
    expect(result.current.breakdownLoading).toBe(false);
  });

  it("resets all metrics when the endpoint reports no open shift", async () => {
    getOpenShiftBreakdown.mockResolvedValueOnce(null);

    const { result } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    await waitFor(() => expect(result.current.ticketsLoading).toBe(false));

    expect(result.current).toMatchObject({
      totalBalance: 0,
      totalTips: 0,
      cashTotal: 0,
      refundedCashTotal: 0,
      totalTickets: 0,
      byPaymentMethod: [],
    });
  });

  it("marks retained metrics stale after a failed refresh and clears the state after retry succeeds", async () => {
    const { result } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    await waitFor(() => expect(result.current.ticketsLoading).toBe(false));

    getOpenShiftBreakdown.mockRejectedValueOnce(new Error("metrics unavailable"));
    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.totalBalance).toBe(125.5);
    expect(result.current.totalTickets).toBe(3);
    expect(result.current.ticketsLoading).toBe(false);
    expect(result.current.metricsRefreshFailed).toBe(true);

    getOpenShiftBreakdown.mockResolvedValueOnce({ ...OPEN_SHIFT_BREAKDOWN, totalSales: 200 });
    await act(async () => {
      await result.current.refresh();
    });

    expect(result.current.totalBalance).toBe(200);
    expect(result.current.metricsRefreshFailed).toBe(false);
  });

  it("ignores an older request that resolves after a newer refresh", async () => {
    const olderRequest = createDeferredPromise();
    const newerRequest = createDeferredPromise();
    getOpenShiftBreakdown
      .mockReturnValueOnce(olderRequest.promise)
      .mockReturnValueOnce(newerRequest.promise);

    const { result } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    let newerRefreshPromise;
    act(() => {
      newerRefreshPromise = result.current.refresh();
    });

    await act(async () => {
      newerRequest.resolvePromise({ ...OPEN_SHIFT_BREAKDOWN, totalSales: 250, totalTickets: 5 });
      await newerRefreshPromise;
    });

    await act(async () => {
      olderRequest.resolvePromise({ ...OPEN_SHIFT_BREAKDOWN, totalSales: 999, totalTickets: 99 });
      await olderRequest.promise;
    });

    expect(result.current.totalBalance).toBe(250);
    expect(result.current.totalTickets).toBe(5);
  });

  it("reset invalidates a pending breakdown request", async () => {
    const pendingBreakdown = createDeferredPromise();
    getOpenShiftBreakdown.mockReturnValueOnce(pendingBreakdown.promise);

    const { result } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    act(() => result.current.reset());

    await act(async () => {
      pendingBreakdown.resolvePromise(OPEN_SHIFT_BREAKDOWN);
      await pendingBreakdown.promise;
    });

    expect(result.current).toMatchObject({
      totalBalance: 0,
      totalTips: 0,
      cashTotal: 0,
      refundedCashTotal: 0,
      totalTickets: 0,
      byPaymentMethod: [],
      metricsRefreshFailed: false,
      ticketsLoading: false,
      breakdownLoading: false,
    });
  });
});
