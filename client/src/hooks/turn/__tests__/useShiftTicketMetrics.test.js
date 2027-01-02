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
    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(null));

    expect(shiftMetrics.current).toMatchObject({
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
    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(1);
    expect(shiftMetrics.current).toMatchObject({
      totalBalance: 125.5,
      totalTips: 8.5,
      cashTotal: 75,
      refundedCashTotal: 10,
      totalTickets: 3,
      byPaymentMethod: OPEN_SHIFT_BREAKDOWN.byPaymentMethod,
      breakdownLoading: false,
    });
  });

  it("keeps retrying stale checkout breakdowns until the updated totals arrive", async () => {
    const startingBreakdown = { ...OPEN_SHIFT_BREAKDOWN, totalSales: 6, totalTickets: 6 };
    const breakdownResponses = [
      startingBreakdown,
      startingBreakdown,
      startingBreakdown,
      startingBreakdown,
      { ...startingBreakdown, totalSales: 7, totalTickets: 7 },
    ];
    getOpenShiftBreakdown.mockImplementation(() => Promise.resolve(breakdownResponses.shift()));

    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    await act(async () => {
      await shiftMetrics.current.refreshAfterCheckout();
    });

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(5);
    expect(shiftMetrics.current.totalBalance).toBe(7);
    expect(shiftMetrics.current.totalTickets).toBe(7);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(false);
  });

  it("marks checkout metrics outdated after all stale breakdown retries are exhausted", async () => {
    const startingBreakdown = { ...OPEN_SHIFT_BREAKDOWN, totalSales: 6, totalTickets: 6 };
    const breakdownResponses = [
      startingBreakdown,
      startingBreakdown,
      startingBreakdown,
      startingBreakdown,
      startingBreakdown,
    ];
    getOpenShiftBreakdown.mockImplementation(() => Promise.resolve(breakdownResponses.shift()));

    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    await act(async () => {
      await shiftMetrics.current.refreshAfterCheckout();
    });

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(5);
    expect(shiftMetrics.current.totalBalance).toBe(6);
    expect(shiftMetrics.current.totalTickets).toBe(6);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(true);
  });

  it("retries stale cash refund breakdowns until the updated refund total arrives", async () => {
    const startingBreakdown = { ...OPEN_SHIFT_BREAKDOWN, cashRefunds: 2 };
    const breakdownResponses = [
      startingBreakdown,
      startingBreakdown,
      startingBreakdown,
      startingBreakdown,
      { ...startingBreakdown, cashRefunds: 3 },
    ];
    getOpenShiftBreakdown.mockImplementation(() => Promise.resolve(breakdownResponses.shift()));

    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    await act(async () => {
      await shiftMetrics.current.refresh({ minimumCashRefundTotal: 3 });
    });

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(5);
    expect(shiftMetrics.current.refundedCashTotal).toBe(3);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(false);
  });

  it("marks refund metrics outdated after all stale breakdown retries are exhausted", async () => {
    const startingBreakdown = { ...OPEN_SHIFT_BREAKDOWN, cashRefunds: 2 };
    const breakdownResponses = Array(5).fill(startingBreakdown);
    getOpenShiftBreakdown.mockImplementation(() => Promise.resolve(breakdownResponses.shift()));

    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    await act(async () => {
      await shiftMetrics.current.refresh({ minimumCashRefundTotal: 3 });
    });

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(5);
    expect(shiftMetrics.current.refundedCashTotal).toBe(2);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(true);
  });

  it("sets both loading aliases while the breakdown request is pending", async () => {
    const pendingBreakdown = createDeferredPromise();
    getOpenShiftBreakdown.mockReturnValueOnce(pendingBreakdown.promise);

    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    expect(shiftMetrics.current.ticketsLoading).toBe(true);
    expect(shiftMetrics.current.breakdownLoading).toBe(true);

    await act(async () => {
      pendingBreakdown.resolvePromise(OPEN_SHIFT_BREAKDOWN);
      await pendingBreakdown.promise;
    });

    expect(shiftMetrics.current.ticketsLoading).toBe(false);
    expect(shiftMetrics.current.breakdownLoading).toBe(false);
  });

  it("resets all metrics when the endpoint reports no open shift", async () => {
    getOpenShiftBreakdown.mockResolvedValueOnce(null);

    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));

    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    expect(shiftMetrics.current).toMatchObject({
      totalBalance: 0,
      totalTips: 0,
      cashTotal: 0,
      refundedCashTotal: 0,
      totalTickets: 0,
      byPaymentMethod: [],
    });
  });

  it("automatically retries a transient network failure once", async () => {
    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    getOpenShiftBreakdown
      .mockRejectedValueOnce(new TypeError("network unavailable"))
      .mockResolvedValueOnce({ ...OPEN_SHIFT_BREAKDOWN, totalSales: 200 });
    await act(async () => {
      await shiftMetrics.current.refresh();
    });

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(3);
    expect(shiftMetrics.current.totalBalance).toBe(200);
    expect(shiftMetrics.current.ticketsLoading).toBe(false);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(false);
  });

  it.each([408, 429, 503])("automatically retries HTTP %s once", async (responseStatus) => {
    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    const transientHttpError = new Error("metrics unavailable");
    transientHttpError.status = responseStatus;
    getOpenShiftBreakdown
      .mockRejectedValueOnce(transientHttpError)
      .mockResolvedValueOnce({ ...OPEN_SHIFT_BREAKDOWN, totalSales: 200 });

    await act(async () => {
      await shiftMetrics.current.refresh();
    });

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(3);
    expect(shiftMetrics.current.totalBalance).toBe(200);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(false);
  });

  it("marks retained metrics stale after the automatic retry fails and clears the state after manual retry succeeds", async () => {
    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    const transientHttpError = new Error("metrics unavailable");
    transientHttpError.status = 503;
    getOpenShiftBreakdown
      .mockRejectedValueOnce(transientHttpError)
      .mockRejectedValueOnce(transientHttpError);
    await act(async () => {
      await shiftMetrics.current.refresh();
    });

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(3);
    expect(shiftMetrics.current.totalBalance).toBe(125.5);
    expect(shiftMetrics.current.totalTickets).toBe(3);
    expect(shiftMetrics.current.ticketsLoading).toBe(false);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(true);

    getOpenShiftBreakdown.mockResolvedValueOnce({ ...OPEN_SHIFT_BREAKDOWN, totalSales: 200 });
    await act(async () => {
      await shiftMetrics.current.refresh();
    });

    expect(shiftMetrics.current.totalBalance).toBe(200);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(false);
  });

  it("does not retry non-retryable client errors", async () => {
    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    await waitFor(() => expect(shiftMetrics.current.ticketsLoading).toBe(false));

    const unauthorizedError = new Error("unauthorized");
    unauthorizedError.status = 401;
    getOpenShiftBreakdown.mockRejectedValueOnce(unauthorizedError);

    await act(async () => {
      await shiftMetrics.current.refresh();
    });

    expect(getOpenShiftBreakdown).toHaveBeenCalledTimes(2);
    expect(shiftMetrics.current.metricsRefreshFailed).toBe(true);
  });

  it("ignores an older request that resolves after a newer refresh", async () => {
    const olderRequest = createDeferredPromise();
    const newerRequest = createDeferredPromise();
    getOpenShiftBreakdown
      .mockReturnValueOnce(olderRequest.promise)
      .mockReturnValueOnce(newerRequest.promise);

    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    let newerRefreshPromise;
    act(() => {
      newerRefreshPromise = shiftMetrics.current.refresh();
    });

    await act(async () => {
      newerRequest.resolvePromise({ ...OPEN_SHIFT_BREAKDOWN, totalSales: 250, totalTickets: 5 });
      await newerRefreshPromise;
    });

    await act(async () => {
      olderRequest.resolvePromise({ ...OPEN_SHIFT_BREAKDOWN, totalSales: 999, totalTickets: 99 });
      await olderRequest.promise;
    });

    expect(shiftMetrics.current.totalBalance).toBe(250);
    expect(shiftMetrics.current.totalTickets).toBe(5);
  });

  it("reset invalidates a pending breakdown request", async () => {
    const pendingBreakdown = createDeferredPromise();
    getOpenShiftBreakdown.mockReturnValueOnce(pendingBreakdown.promise);

    const { result: shiftMetrics } = renderHook(() => useShiftTicketMetrics(OPEN_SHIFT_DATA));
    act(() => shiftMetrics.current.reset());

    await act(async () => {
      pendingBreakdown.resolvePromise(OPEN_SHIFT_BREAKDOWN);
      await pendingBreakdown.promise;
    });

    expect(shiftMetrics.current).toMatchObject({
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
