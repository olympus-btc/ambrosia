import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { MarkInvoicePaidModal } from "../MarkInvoicePaidModal";

let mockRenderedSelectErrorMessage;

jest.mock("next-intl", () => ({
  useTranslations: () => (translationKey) => translationKey,
}));

jest.mock("@heroui/react", () => ({
  Button: ({ children, isDisabled, onPress, type = "button" }) => (
    <button type={type} disabled={isDisabled} onClick={onPress}>{children}</button>
  ),
  Input: ({ label, maxLength, onValueChange, value }) => (
    <input
      aria-label={label}
      maxLength={maxLength}
      value={value}
      onChange={(changeEvent) => onValueChange(changeEvent.target.value)}
    />
  ),
  Modal: ({ children, isOpen }) => (isOpen ? <div role="dialog">{children}</div> : null),
  ModalBody: ({ children }) => <div>{children}</div>,
  ModalContent: ({ children }) => <div>{children}</div>,
  ModalFooter: ({ children }) => <div>{children}</div>,
  ModalHeader: ({ children }) => <h2>{children}</h2>,
  Select: ({ children, errorMessage, label, onSelectionChange, selectedKeys }) => {
    mockRenderedSelectErrorMessage = errorMessage;
    return (
      <select
        aria-label={label}
        value={selectedKeys[0] ?? ""}
        onChange={(changeEvent) => onSelectionChange(new Set([changeEvent.target.value]))}
      >
        <option value="" />
        {[children].flat().map((selectItem) => (
          <option key={selectItem.key} value={selectItem.key}>{selectItem.props.children}</option>
        ))}
      </select>
    );
  },
  SelectItem: () => null,
}));

const paymentMethods = [
  { id: "method-cash", name: "Cash" },
  { id: "method-custom", name: "Barter" },
];

const invoice = {
  id: "invoice-1",
  invoiceNumber: "2026-000001",
  status: "generated",
  paymentMethod: "bank",
  currencyAcronym: "USD",
  totalCents: 15000,
};

const lightningInvoice = { ...invoice, paymentMethod: "lightning", bolt11: "lnbc1invoice" };

function renderModal(modalProps = {}) {
  const onConfirm = jest.fn().mockResolvedValue(undefined);
  render(
    <MarkInvoicePaidModal
      invoice={invoice}
      paymentMethods={paymentMethods}
      isOpen
      onClose={jest.fn()}
      onConfirm={onConfirm}
      {...modalProps}
    />,
  );
  return { onConfirm };
}

describe("MarkInvoicePaidModal", () => {
  it("requires a payment method before confirming", () => {
    const { onConfirm } = renderModal();

    fireEvent.submit(screen.getByRole("button", { name: "markPaid.confirmButton" }).closest("form"));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(mockRenderedSelectErrorMessage({ validationDetails: { valueMissing: true }, validationErrors: [] }))
      .toBe("markPaid.methodRequired");
    expect(screen.getByRole("option", { name: "cash" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Barter" })).toBeInTheDocument();
  });

  it("confirms with the method and the trimmed reference", async () => {
    const { onConfirm } = renderModal();

    fireEvent.change(screen.getByLabelText("markPaid.methodLabel"), { target: { value: "method-cash" } });
    fireEvent.change(screen.getByLabelText("markPaid.referenceLabel"), { target: { value: " receipt-7 " } });
    fireEvent.click(screen.getByRole("button", { name: "markPaid.confirmButton" }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({
      paymentMethodId: "method-cash",
      transactionId: "receipt-7",
    }));
  });

  it("sends no reference when it is empty and ignores a second submit while saving", async () => {
    let finishSaving;
    const onConfirm = jest.fn(() => new Promise((resolve) => { finishSaving = resolve; }));
    renderModal({ onConfirm });

    fireEvent.change(screen.getByLabelText("markPaid.methodLabel"), { target: { value: "method-cash" } });
    const submitButton = screen.getByRole("button", { name: "markPaid.confirmButton" });
    fireEvent.submit(submitButton.closest("form"));
    fireEvent.submit(submitButton.closest("form"));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith({ paymentMethodId: "method-cash", transactionId: null });
    finishSaving();
    await waitFor(() => expect(submitButton).toBeEnabled());
  });

  it("warns while the Lightning invoice can still be paid", () => {
    renderModal({ invoice: { ...lightningInvoice, lightningInvoiceExpiresAt: Date.now() + 86_400_000 } });

    expect(screen.getByText("markPaid.lightningStillPayableWarning")).toBeInTheDocument();
  });

  it("does not warn for expired Lightning invoices or bank invoices", () => {
    renderModal({ invoice: { ...lightningInvoice, lightningInvoiceExpiresAt: Date.now() - 86_400_000 } });
    renderModal();

    expect(screen.queryByText("markPaid.lightningStillPayableWarning")).not.toBeInTheDocument();
  });
});
