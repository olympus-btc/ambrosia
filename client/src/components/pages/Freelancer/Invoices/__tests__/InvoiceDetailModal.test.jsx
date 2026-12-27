import { fireEvent, render, screen } from "@testing-library/react";

import { copyToClipboard } from "@/components/shared/Wallet/utils/copyToClipboard";
import { printHtmlDocument } from "@/utils/printHtmlDocument";

import { InvoiceDetailModal } from "../InvoiceDetailModal";

jest.mock("@/utils/printHtmlDocument", () => ({
  printHtmlDocument: jest.fn(),
}));

jest.mock("@/components/shared/Wallet/utils/copyToClipboard", () => ({
  copyToClipboard: jest.fn(),
}));

jest.mock("@providers/configurations/configurationsProvider", () => ({
  useConfigurations: () => ({
    config: {
      businessName: "Freelance Studio",
      businessEmail: "hello@example.com",
    },
  }),
}));

const mockGrantedPermissions = new Set();

jest.mock("@/hooks/usePermission", () => ({
  RequirePermission: ({ allOf, children }) => (
    allOf.every((permissionName) => mockGrantedPermissions.has(permissionName)) ? children : null
  ),
}));

jest.mock("next-intl", () => ({
  useTranslations: () => (translationKey) => translationKey,
}));

jest.mock("@heroui/react", () => ({
  Chip: ({ children: chipLabel }) => <span>{chipLabel}</span>,
  Button: ({ children, isDisabled, onClick, onPress }) => (
    <button type="button" disabled={isDisabled} onClick={onPress ?? onClick}>{children}</button>
  ),
  Modal: ({ children, isOpen }) => (isOpen ? <div role="dialog">{children}</div> : null),
  ModalBody: ({ children }) => <div>{children}</div>,
  ModalContent: ({ children }) => <div>{children}</div>,
  ModalFooter: ({ children }) => <div>{children}</div>,
  ModalHeader: ({ children }) => <h2>{children}</h2>,
  Spinner: () => <div>spinner</div>,
}));

const invoice = {
  id: "invoice-1",
  invoiceNumber: "2026-0001",
  clientName: "Acme",
  periodStart: "2026-10-01",
  periodEnd: "2026-10-31",
  status: "draft",
  paymentMethod: "bank",
  currencyAcronym: "USD",
  totalCents: 15000,
  payoutSnapshot: JSON.stringify({
    accountHolder: "Freelance Studio",
    bankName: "Bank A",
  }),
  lineItems: [{
    id: "line-1",
    projectName: "Website",
    taskName: "Development",
    quantityMinutes: 90,
    rateCents: 10000,
    amountCents: 15000,
  }],
};

const lightningInvoice = {
  ...invoice,
  paymentMethod: "lightning",
  payoutSnapshot: null,
  bolt11: "lnbc1invoice",
};

const paidLightningInvoice = {
  ...lightningInvoice,
  status: "paid",
  payments: [{
    id: "payment-1",
    paymentMethodName: "Cash",
    transactionId: "receipt-7",
    amountCents: 15000,
    paidAt: "2026-12-17T10:30:00",
    canBeUndone: true,
  }],
};

const lightningPayment = {
  id: "payment-2",
  paymentMethodName: "BTC",
  transactionId: "lightning-hash",
  amountCents: 15000,
  paidAt: "2026-12-18T10:30:00",
  canBeUndone: false,
};

describe("InvoiceDetailModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGrantedPermissions.clear();
    mockGrantedPermissions.add("invoices_pay");
  });

  it("prints the invoice document from the detail modal", () => {
    render(
      <InvoiceDetailModal
        invoice={invoice}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "printInvoice" }));

    expect(printHtmlDocument).toHaveBeenCalledWith(expect.objectContaining({
      title: "2026-0001",
      htmlContent: expect.stringContaining("Freelance Studio"),
    }));
    expect(printHtmlDocument).toHaveBeenCalledWith(expect.objectContaining({
      htmlContent: expect.stringContaining("Development"),
    }));
  });

  it("copies the complete Lightning invoice from the detail modal", () => {
    render(
      <InvoiceDetailModal
        invoice={lightningInvoice}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "copyButton" }));

    expect(copyToClipboard).toHaveBeenCalledWith("lnbc1invoice", expect.any(Function));
  });

  it("does not offer to copy a Lightning invoice for bank payments", () => {
    render(
      <InvoiceDetailModal
        invoice={invoice}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "copyButton" })).not.toBeInTheDocument();
  });

  it("shows when an active Lightning invoice expires", () => {
    render(
      <InvoiceDetailModal
        invoice={{ ...lightningInvoice, lightningInvoiceExpiresAt: Date.now() + 86_400_000 }}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText(/^lightningExpiresOn .+/)).toBeInTheDocument();
    expect(screen.queryByText("lightningExpired")).not.toBeInTheDocument();
  });

  it("flags an unpaid Lightning invoice whose QR code already expired", () => {
    render(
      <InvoiceDetailModal
        invoice={{ ...lightningInvoice, lightningInvoiceExpiresAt: Date.now() - 86_400_000 }}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText("lightningExpired")).toBeInTheDocument();
  });

  it("replaces the payment instructions with the payment when the invoice is paid", () => {
    render(
      <InvoiceDetailModal
        invoice={{ ...paidLightningInvoice, lightningInvoiceExpiresAt: Date.now() - 86_400_000 }}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
      />,
    );

    expect(screen.queryByText("lightningExpired")).not.toBeInTheDocument();
    expect(screen.queryByText("lnbc1invoice")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "markPaid.openButton" })).not.toBeInTheDocument();
    expect(screen.getByText("cash")).toBeInTheDocument();
    expect(screen.getByText("receipt-7")).toBeInTheDocument();
  });

  it("offers to mark an unpaid invoice as paid", () => {
    const onMarkAsPaid = jest.fn();
    render(
      <InvoiceDetailModal invoice={invoice} isLoading={false} isOpen onClose={jest.fn()} onMarkAsPaid={onMarkAsPaid} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "markPaid.openButton" }));

    expect(onMarkAsPaid).toHaveBeenCalledTimes(1);
  });

  it("offers to undo only payments that were registered manually", () => {
    const onUndoPayment = jest.fn();
    const { rerender } = render(
      <InvoiceDetailModal
        invoice={paidLightningInvoice}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
        onUndoPayment={onUndoPayment}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "payment.undoButton" }));
    expect(onUndoPayment).toHaveBeenCalledTimes(1);

    rerender(
      <InvoiceDetailModal
        invoice={{ ...paidLightningInvoice, payments: [lightningPayment] }}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
        onUndoPayment={onUndoPayment}
      />,
    );
    expect(screen.queryByRole("button", { name: "payment.undoButton" })).not.toBeInTheDocument();
  });

  it("lists both payments and warns when the invoice was paid twice", () => {
    render(
      <InvoiceDetailModal
        invoice={{ ...paidLightningInvoice, payments: [...paidLightningInvoice.payments, lightningPayment] }}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
        onUndoPayment={jest.fn()}
      />,
    );

    expect(screen.getByText("payment.severalTitle")).toBeInTheDocument();
    expect(screen.getByText("payment.overpaidWarning")).toBeInTheDocument();
    expect(screen.getByText("receipt-7")).toBeInTheDocument();
    expect(screen.getByText("lightning-hash")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "payment.undoButton" })).toBeInTheDocument();
  });

  it("does not warn when the invoice was paid once", () => {
    render(<InvoiceDetailModal invoice={paidLightningInvoice} isLoading={false} isOpen onClose={jest.fn()} />);

    expect(screen.getByText("payment.title")).toBeInTheDocument();
    expect(screen.queryByText("payment.overpaidWarning")).not.toBeInTheDocument();
  });

  it("hides the payment actions without the pay permission", () => {
    mockGrantedPermissions.clear();
    const { rerender } = render(
      <InvoiceDetailModal invoice={invoice} isLoading={false} isOpen onClose={jest.fn()} />,
    );
    expect(screen.queryByRole("button", { name: "markPaid.openButton" })).not.toBeInTheDocument();

    rerender(<InvoiceDetailModal invoice={paidLightningInvoice} isLoading={false} isOpen onClose={jest.fn()} />);
    expect(screen.queryByRole("button", { name: "payment.undoButton" })).not.toBeInTheDocument();
  });

  it("disables print while invoice details are loading", () => {
    render(
      <InvoiceDetailModal
        invoice={null}
        isLoading
        isOpen
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "printInvoice" })).toBeDisabled();
  });
});
