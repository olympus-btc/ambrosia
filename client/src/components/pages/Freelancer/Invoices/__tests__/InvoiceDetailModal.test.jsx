import { fireEvent, render, screen } from "@testing-library/react";

import { copyToClipboard } from "@/components/shared/Wallet/utils/copyToClipboard";
import { printHtmlDocument } from "@/utils/printHtmlDocument";

import { InvoiceDetailModal } from "../InvoiceDetailModal";
import { LIGHTNING_INVOICE_SELECTION_FONT_FAMILY } from "../lightningInvoiceSelectionFont";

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
  payment: {
    paymentMethodName: "Cash",
    transactionId: "receipt-7",
    paidAt: "2026-12-17T10:30:00",
    canBeUndone: true,
  },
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

  it("prints the Lightning invoice with the font that makes it selectable in the PDF", () => {
    const canvasContext = { scale: jest.fn(), fillText: jest.fn() };
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext);
    jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,invoice");

    render(
      <InvoiceDetailModal
        invoice={lightningInvoice}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "printInvoice" }));

    expect(printHtmlDocument).toHaveBeenCalledWith(expect.objectContaining({
      htmlContent: expect.stringContaining(LIGHTNING_INVOICE_SELECTION_FONT_FAMILY),
      documentFonts: [{ fontFamily: LIGHTNING_INVOICE_SELECTION_FONT_FAMILY, fontFile: expect.any(Uint8Array) }],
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

  it("offers to mark as unpaid only invoices that were not paid through the Lightning node", () => {
    const onMarkAsUnpaid = jest.fn();
    const { rerender } = render(
      <InvoiceDetailModal
        invoice={paidLightningInvoice}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
        onMarkAsUnpaid={onMarkAsUnpaid}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "payment.undoButton" }));
    expect(onMarkAsUnpaid).toHaveBeenCalledTimes(1);

    rerender(
      <InvoiceDetailModal
        invoice={{ ...paidLightningInvoice, payment: { ...paidLightningInvoice.payment, canBeUndone: false } }}
        isLoading={false}
        isOpen
        onClose={jest.fn()}
        onMarkAsUnpaid={onMarkAsUnpaid}
      />,
    );
    expect(screen.queryByRole("button", { name: "payment.undoButton" })).not.toBeInTheDocument();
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
