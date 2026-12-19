import { act, useEffect } from "react";

import { render, screen, waitFor } from "@testing-library/react";

import { httpClient, parseJsonResponse } from "@/lib/http";

import { useFreelanceInvoices } from "../useFreelanceInvoices";

jest.mock("@/lib/http", () => ({
  httpClient: jest.fn(),
  parseJsonResponse: jest.fn(),
}));

const hookHandlers = {};

function FreelanceInvoicesHookTestComponent() {
  const {
    invoices,
    selectedInvoice,
    loading,
    error: loadError,
    forbidden,
    fetchInvoiceDetail,
    refreshInvoice,
    createFreelanceInvoice,
    previewFreelanceInvoice,
    fetchInvoicePaymentMethods,
    registerManualPayment,
    undoManualPayment,
  } = useFreelanceInvoices({ skipForbiddenRedirect: true });

  useEffect(() => {
    hookHandlers.fetchInvoiceDetail = fetchInvoiceDetail;
    hookHandlers.refreshInvoice = refreshInvoice;
    hookHandlers.createFreelanceInvoice = createFreelanceInvoice;
    hookHandlers.previewFreelanceInvoice = previewFreelanceInvoice;
    hookHandlers.fetchInvoicePaymentMethods = fetchInvoicePaymentMethods;
    hookHandlers.registerManualPayment = registerManualPayment;
    hookHandlers.undoManualPayment = undoManualPayment;
  }, [
    fetchInvoiceDetail,
    refreshInvoice,
    createFreelanceInvoice,
    previewFreelanceInvoice,
    fetchInvoicePaymentMethods,
    registerManualPayment,
    undoManualPayment,
  ]);

  return (
    <div>
      <span data-testid="loading">{loading ? "yes" : "no"}</span>
      <span data-testid="count">{invoices.length}</span>
      <span data-testid="first-invoice-number">{invoices[0]?.invoiceNumber ?? ""}</span>
      <span data-testid="selected-invoice-number">{selectedInvoice?.invoiceNumber ?? ""}</span>
      <span data-testid="error">{loadError ? "yes" : "no"}</span>
      <span data-testid="forbidden">{forbidden ? "yes" : "no"}</span>
    </div>
  );
}

describe("useFreelanceInvoices", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("loads freelance invoices on mount", async () => {
    httpClient.mockResolvedValueOnce({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce([{ id: "invoice-1", invoiceNumber: "2026-0001" }]);

    render(<FreelanceInvoicesHookTestComponent />);

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));
    expect(screen.getByTestId("count")).toHaveTextContent("1");
    expect(screen.getByTestId("first-invoice-number")).toHaveTextContent("2026-0001");
    expect(screen.getByTestId("error")).toHaveTextContent("no");
    expect(httpClient).toHaveBeenCalledWith("/freelance/invoices", { skipForbiddenRedirect: true });
  });

  it("tracks forbidden invoice list responses", async () => {
    httpClient.mockResolvedValueOnce({ ok: false, status: 403 });

    render(<FreelanceInvoicesHookTestComponent />);

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));
    expect(screen.getByTestId("forbidden")).toHaveTextContent("yes");
    expect(screen.getByTestId("count")).toHaveTextContent("0");
  });

  it("loads invoice details", async () => {
    httpClient.mockResolvedValueOnce({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce([]);
    httpClient.mockResolvedValueOnce({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce({ id: "invoice-1", invoiceNumber: "2026-0001" });

    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));

    let invoiceDetail;
    await act(async () => {
      invoiceDetail = await hookHandlers.fetchInvoiceDetail("invoice-1");
    });

    expect(invoiceDetail).toEqual({ id: "invoice-1", invoiceNumber: "2026-0001" });
    expect(screen.getByTestId("selected-invoice-number")).toHaveTextContent("2026-0001");
    expect(httpClient).toHaveBeenCalledWith("/freelance/invoices/invoice-1", {
      skipForbiddenRedirect: true,
    });
  });

  function mockInvoiceResponses(invoiceById) {
    httpClient.mockImplementation(async (path) => ({ ok: true, status: 200, path }));
    parseJsonResponse.mockImplementation(async ({ path }) => (
      path === "/freelance/invoices" ? Object.values(invoiceById) : invoiceById[path.split("/").at(-1)]
    ));
  }

  it("refreshes the list and the open invoice without showing the loading state", async () => {
    const invoiceById = { "invoice-1": { id: "invoice-1", invoiceNumber: "before payment" } };
    mockInvoiceResponses(invoiceById);
    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));
    await act(() => hookHandlers.fetchInvoiceDetail("invoice-1"));

    invoiceById["invoice-1"] = { id: "invoice-1", invoiceNumber: "after payment" };
    let refreshPromise;
    act(() => {
      refreshPromise = hookHandlers.refreshInvoice("invoice-1");
    });
    expect(screen.getByTestId("loading")).toHaveTextContent("no");
    await act(() => refreshPromise);

    expect(screen.getByTestId("first-invoice-number")).toHaveTextContent("after payment");
    expect(screen.getByTestId("selected-invoice-number")).toHaveTextContent("after payment");
  });

  it("does not replace the open invoice when another one is refreshed", async () => {
    mockInvoiceResponses({
      "invoice-1": { id: "invoice-1", invoiceNumber: "2026-0001" },
      "invoice-2": { id: "invoice-2", invoiceNumber: "2026-0002" },
    });
    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));
    await act(() => hookHandlers.fetchInvoiceDetail("invoice-1"));

    await act(() => hookHandlers.refreshInvoice("invoice-2"));

    expect(screen.getByTestId("selected-invoice-number")).toHaveTextContent("2026-0001");
  });

  it("creates a freelance invoice and refetches the list", async () => {
    const invoiceRequest = {
      clientId: "client-1",
      periodStart: "2026-10-01",
      periodEnd: "2026-10-31",
      payoutAccountId: "payout-1",
    };

    httpClient.mockResolvedValue({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce([]);
    parseJsonResponse.mockResolvedValueOnce({ id: "invoice-1", invoiceNumber: "2026-0001" });
    parseJsonResponse.mockResolvedValueOnce([{ id: "invoice-1", invoiceNumber: "2026-0001" }]);

    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));

    let createdInvoice;
    await act(async () => {
      createdInvoice = await hookHandlers.createFreelanceInvoice(invoiceRequest);
    });

    expect(createdInvoice).toEqual({ id: "invoice-1", invoiceNumber: "2026-0001" });
    expect(httpClient).toHaveBeenCalledWith("/freelance/invoices", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(invoiceRequest),
      skipForbiddenRedirect: true,
    });
    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("1"));
  });

  it("previews a freelance invoice without refetching the list", async () => {
    const invoiceRequest = {
      clientId: "client-1",
      periodStart: "2026-10-01",
      periodEnd: "2026-10-31",
      payoutAccountId: "payout-1",
    };

    httpClient.mockResolvedValueOnce({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce([]);
    httpClient.mockResolvedValueOnce({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce({ totalCents: 10_000, lineItems: [{ projectName: "Website" }] });

    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));

    let invoicePreview;
    await act(async () => {
      invoicePreview = await hookHandlers.previewFreelanceInvoice(invoiceRequest);
    });

    expect(invoicePreview).toEqual({ totalCents: 10_000, lineItems: [{ projectName: "Website" }] });
    expect(httpClient).toHaveBeenCalledWith("/freelance/invoices/preview", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(invoiceRequest),
      skipForbiddenRedirect: true,
    });
    expect(httpClient).toHaveBeenCalledTimes(2);
  });

  it("registers and undoes a manual payment, refreshing the open invoice and the list", async () => {
    const manualPaymentRequest = { paymentMethodId: "method-cash", transactionId: "receipt-7" };
    httpClient.mockResolvedValue({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce([]);
    parseJsonResponse.mockResolvedValueOnce({ id: "invoice-1", invoiceNumber: "paid-invoice" });
    parseJsonResponse.mockResolvedValueOnce([{ id: "invoice-1", invoiceNumber: "paid-invoice" }]);
    parseJsonResponse.mockResolvedValueOnce({ id: "invoice-1", invoiceNumber: "unpaid-invoice" });
    parseJsonResponse.mockResolvedValueOnce([{ id: "invoice-1", invoiceNumber: "unpaid-invoice" }]);

    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));

    await act(async () => {
      await hookHandlers.registerManualPayment("invoice-1", manualPaymentRequest);
    });
    expect(httpClient).toHaveBeenCalledWith("/freelance/invoices/invoice-1/manual-payment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(manualPaymentRequest),
      skipForbiddenRedirect: true,
    });
    expect(screen.getByTestId("selected-invoice-number")).toHaveTextContent("paid-invoice");
    expect(screen.getByTestId("first-invoice-number")).toHaveTextContent("paid-invoice");

    await act(async () => {
      await hookHandlers.undoManualPayment("invoice-1");
    });
    expect(httpClient).toHaveBeenCalledWith("/freelance/invoices/invoice-1/manual-payment", {
      method: "DELETE",
      skipForbiddenRedirect: true,
    });
    expect(screen.getByTestId("selected-invoice-number")).toHaveTextContent("unpaid-invoice");
    expect(screen.getByTestId("first-invoice-number")).toHaveTextContent("unpaid-invoice");
  });

  it("loads the invoice payment methods", async () => {
    httpClient.mockResolvedValue({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce([]);
    parseJsonResponse.mockResolvedValueOnce([{ id: "method-cash", name: "Cash" }]);

    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));

    await expect(hookHandlers.fetchInvoicePaymentMethods()).resolves.toEqual([{ id: "method-cash", name: "Cash" }]);
    expect(httpClient).toHaveBeenCalledWith("/freelance/invoices/payment-methods", { skipForbiddenRedirect: true });
  });

  it("throws parsed errors when a manual payment is rejected", async () => {
    httpClient.mockResolvedValueOnce({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce([]);
    httpClient.mockResolvedValueOnce({ ok: false, status: 400 });
    parseJsonResponse.mockResolvedValueOnce({ message: "Freelance invoice is already paid" });

    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));

    await expect(hookHandlers.registerManualPayment("invoice-1", {})).rejects.toMatchObject({
      status: 400,
      responseMessage: "Freelance invoice is already paid",
    });
  });

  it("throws parsed errors when invoice creation fails", async () => {
    httpClient.mockResolvedValueOnce({ ok: true, status: 200 });
    parseJsonResponse.mockResolvedValueOnce([]);
    httpClient.mockResolvedValueOnce({ ok: false, status: 400 });
    parseJsonResponse.mockResolvedValueOnce({ message: "No billable entries" });

    render(<FreelanceInvoicesHookTestComponent />);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("no"));

    await expect(hookHandlers.createFreelanceInvoice({ clientId: "client-1" })).rejects.toMatchObject({
      message: "Error creating freelance invoice",
      status: 400,
      responseMessage: "No billable entries",
    });
  });
});
