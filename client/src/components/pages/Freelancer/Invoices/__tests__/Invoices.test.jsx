import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { useFreelanceInvoices } from "../../hooks";
import { Invoices } from "../Invoices";

let mockPaymentListener;

jest.mock("next-intl", () => ({
  useTranslations: () => (translationKey) => translationKey,
}));

jest.mock("@heroui/react", () => ({
  addToast: jest.fn(),
  Button: ({ children, onPress }) => <button type="button" onClick={onPress}>{children}</button>,
  Spinner: () => <div>spinner</div>,
}));

jest.mock("@/hooks/usePaymentWebsocket", () => {
  const onPayment = (listener) => {
    mockPaymentListener = listener;
    return () => {};
  };
  return { usePaymentWebsocket: () => ({ onPayment }) };
});

jest.mock("@/hooks/usePermission", () => ({
  RequirePermission: ({ children }) => children,
}));

jest.mock("../../hooks", () => ({
  useCurrencies: () => ({ currencies: [] }),
  useFreelanceClients: () => ({ clients: [] }),
  useFreelanceInvoices: jest.fn(),
  usePayoutAccounts: () => ({ payoutAccounts: [] }),
}));

jest.mock("../GenerateInvoiceModal", () => ({ GenerateInvoiceModal: () => null }));
jest.mock("../InvoiceDetailModal", () => ({
  InvoiceDetailModal: ({ onMarkAsPaid }) => <button type="button" onClick={onMarkAsPaid}>open mark paid</button>,
}));
jest.mock("../InvoicesList", () => ({ InvoicesList: () => <div>invoices list</div> }));
jest.mock("../MarkInvoicePaidModal", () => ({
  MarkInvoicePaidModal: ({ isOpen }) => (isOpen ? <div>mark paid modal</div> : null),
}));
jest.mock("../UndoInvoicePaymentModal", () => ({ UndoInvoicePaymentModal: () => null }));

const lightningInvoice = { id: "invoice-1", paymentHash: "invoice-hash", status: "generated" };
const bankInvoice = { id: "invoice-2", status: "generated" };

describe("Invoices", () => {
  const refreshInvoice = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    refreshInvoice.mockResolvedValue(undefined);
    useFreelanceInvoices.mockReturnValue({
      invoices: [bankInvoice, lightningInvoice],
      selectedInvoice: lightningInvoice,
      loading: false,
      fetchInvoicePaymentMethods: jest.fn().mockResolvedValue([]),
      refreshInvoice,
    });
  });

  it("refreshes the invoice and closes its mark as paid modal when the payment arrives", async () => {
    render(<Invoices />);
    fireEvent.click(screen.getByText("open mark paid"));
    expect(await screen.findByText("mark paid modal")).toBeInTheDocument();

    await act(() => mockPaymentListener({ paymentHash: "invoice-hash" }));

    expect(refreshInvoice).toHaveBeenCalledWith("invoice-1");
    await waitFor(() => expect(screen.queryByText("mark paid modal")).not.toBeInTheDocument());
  });

  it("ignores payments that do not belong to a listed invoice", async () => {
    render(<Invoices />);

    await act(() => mockPaymentListener({ paymentHash: "store-sale-hash" }));
    await act(() => mockPaymentListener({}));

    expect(refreshInvoice).not.toHaveBeenCalled();
  });

  it("keeps the page usable when the refresh fails", async () => {
    refreshInvoice.mockRejectedValue(new Error("offline"));
    render(<Invoices />);

    await act(() => mockPaymentListener({ paymentHash: "invoice-hash" }));

    expect(screen.getByText("invoices list")).toBeInTheDocument();
  });
});
