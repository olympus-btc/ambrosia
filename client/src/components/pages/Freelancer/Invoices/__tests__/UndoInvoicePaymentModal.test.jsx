import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { UndoInvoicePaymentModal } from "../UndoInvoicePaymentModal";

jest.mock("next-intl", () => ({
  useTranslations: () => (translationKey) => translationKey,
}));

jest.mock("@heroui/react", () => ({
  Button: ({ children, isDisabled, onPress }) => (
    <button type="button" disabled={isDisabled} onClick={onPress}>{children}</button>
  ),
  Modal: ({ children, isOpen }) => (isOpen ? <div role="dialog">{children}</div> : null),
  ModalBody: ({ children }) => <div>{children}</div>,
  ModalContent: ({ children }) => <div>{children}</div>,
  ModalFooter: ({ children }) => <div>{children}</div>,
  ModalHeader: ({ children }) => <h2>{children}</h2>,
}));

describe("UndoInvoicePaymentModal", () => {
  it("undoes the payment only after confirming", async () => {
    const onConfirm = jest.fn().mockResolvedValue(undefined);
    render(
      <UndoInvoicePaymentModal invoice={{ invoiceNumber: "2026-000001" }} isOpen onClose={jest.fn()} onConfirm={onConfirm} />,
    );
    expect(onConfirm).not.toHaveBeenCalled();

    const confirmButton = screen.getByRole("button", { name: "undoPayment.confirmButton" });
    fireEvent.click(confirmButton);

    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(confirmButton).toBeEnabled());
  });

  it("stays usable when undoing fails", async () => {
    const onConfirm = jest.fn().mockRejectedValue(new Error("failed"));
    render(
      <UndoInvoicePaymentModal invoice={{ invoiceNumber: "2026-000001" }} isOpen onClose={jest.fn()} onConfirm={onConfirm} />,
    );

    const confirmButton = screen.getByRole("button", { name: "undoPayment.confirmButton" });
    fireEvent.click(confirmButton);

    await waitFor(() => expect(confirmButton).toBeEnabled());
  });

  it("explains that the invoice stays paid when the Lightning payment remains", () => {
    render(
      <UndoInvoicePaymentModal
        invoice={{ invoiceNumber: "2026-000001", payments: [{ canBeUndone: true }, { canBeUndone: false }] }}
        isOpen
        onClose={jest.fn()}
        onConfirm={jest.fn()}
      />,
    );

    expect(screen.getByText("undoPayment.keepsLightningDescription")).toBeInTheDocument();
  });
});
