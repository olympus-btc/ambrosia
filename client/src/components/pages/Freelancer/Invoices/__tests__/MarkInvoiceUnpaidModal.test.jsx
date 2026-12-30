import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { MarkInvoiceUnpaidModal } from "../MarkInvoiceUnpaidModal";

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

describe("MarkInvoiceUnpaidModal", () => {
  it("marks the invoice as unpaid only after confirming", async () => {
    const onConfirm = jest.fn().mockResolvedValue(undefined);
    render(
      <MarkInvoiceUnpaidModal invoice={{ invoiceNumber: "2026-000001" }} isOpen onClose={jest.fn()} onConfirm={onConfirm} />,
    );
    expect(onConfirm).not.toHaveBeenCalled();

    const confirmButton = screen.getByRole("button", { name: "undoPayment.confirmButton" });
    fireEvent.click(confirmButton);

    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(confirmButton).toBeEnabled());
  });

  it("stays usable when marking as unpaid fails", async () => {
    const onConfirm = jest.fn().mockRejectedValue(new Error("failed"));
    render(
      <MarkInvoiceUnpaidModal invoice={{ invoiceNumber: "2026-000001" }} isOpen onClose={jest.fn()} onConfirm={onConfirm} />,
    );

    const confirmButton = screen.getByRole("button", { name: "undoPayment.confirmButton" });
    fireEvent.click(confirmButton);

    await waitFor(() => expect(confirmButton).toBeEnabled());
  });
});
