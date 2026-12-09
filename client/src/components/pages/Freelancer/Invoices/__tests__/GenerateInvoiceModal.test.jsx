import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { GenerateInvoiceModal } from "../GenerateInvoiceModal";

jest.mock("next-intl", () => ({
  useTranslations: () => (translationKey) => translationKey,
}));

jest.mock("@/components/hooks/useBitcoinPrice", () => ({
  useBitcoinPrice: () => ({ currentRate: 47183, isLoading: false }),
}));

jest.mock("@/providers/configurations/configurationsProvider", () => ({
  useConfigurations: () => ({
    config: { businessName: "Alice Freelance", lightningInvoiceExpiryDays: 14 },
  }),
}));

jest.mock("@heroui/react", () => ({
  Button: ({ children: buttonLabel, isDisabled, onPress, type: buttonType = "button" }) => (
    <button type={buttonType} disabled={isDisabled} onClick={onPress}>{buttonLabel}</button>
  ),
  DateInput: ({ label: dateLabel, value: dateValue, onChange: onDateChange }) => (
    <input
      aria-label={dateLabel}
      value={dateValue?.toString() ?? ""}
      onChange={(dateChangeEvent) => onDateChange(dateChangeEvent.target.value)}
    />
  ),
  Modal: ({ children: modalContent, isOpen }) => (isOpen ? <div role="dialog">{modalContent}</div> : null),
  ModalBody: ({ children: modalBodyContent }) => <div>{modalBodyContent}</div>,
  ModalContent: ({ children: modalSections }) => <div>{modalSections}</div>,
  ModalFooter: ({ children: modalFooterActions }) => <div>{modalFooterActions}</div>,
  ModalHeader: ({ children: modalTitle }) => <h2>{modalTitle}</h2>,
  Select: ({
    label: selectLabel,
    children: selectOptions,
    description: selectDescription,
    onSelectionChange: onSelectOptionChange,
    selectedKeys: selectedOptionKeys,
  }) => (
    <>
      <select
        aria-label={selectLabel}
        value={selectedOptionKeys?.[0] ?? ""}
        onChange={(selectChangeEvent) => onSelectOptionChange(new Set([selectChangeEvent.target.value]))}
      >
        {[].concat(selectOptions).flat().map((selectOption) => (
          <option key={selectOption.key} value={selectOption.key}>{selectOption.props.children}</option>
        ))}
      </select>
      {selectDescription && <p>{selectDescription}</p>}
    </>
  ),
  SelectItem: ({ children: selectOptionLabel }) => selectOptionLabel,
}));

const lightningClient = { id: "client-alice", name: "Alice", paymentMethod: "lightning", currencyId: "currency-usd" };
const bankClient = { id: "client-bob", name: "Bob", paymentMethod: "bank", currencyId: "currency-usd" };
const currencies = [{ id: "currency-usd", acronym: "USD" }];
const bankPayoutAccount = { id: "payout-bob", type: "bank", accountHolder: "Bob" };
const invoicePreview = { lineItems: [], totalCents: 10000, currencyAcronym: "USD" };

function renderGenerateInvoiceModal({ clients, onPreview = jest.fn().mockResolvedValue(invoicePreview), onSubmit = jest.fn().mockResolvedValue({}) }) {
  render(
    <GenerateInvoiceModal
      clients={clients}
      currencies={currencies}
      isOpen
      onClose={jest.fn()}
      onPreview={onPreview}
      onSubmit={onSubmit}
      payoutAccounts={[bankPayoutAccount]}
    />,
  );
  fireEvent.change(screen.getByLabelText("generate.periodStartLabel"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("generate.periodEndLabel"), { target: { value: "2026-11-30" } });
  return { onPreview, onSubmit };
}

describe("GenerateInvoiceModal", () => {
  it("pre-fills the Lightning payment term from the business configuration", () => {
    renderGenerateInvoiceModal({ clients: [lightningClient] });

    expect(screen.getByLabelText("generate.lightningInvoiceExpiryLabel")).toHaveValue("14");
    expect(screen.getByText("generate.lightningInvoiceLongExpiryWarning")).toBeInTheDocument();
    expect(screen.getByText(
      /^generate\.lightningInvoiceExpirySummary .+ \(14 generate\.lightningInvoiceExpiryMultipleDaysUnit\)$/,
    )).toBeInTheDocument();
  });

  it("sends the selected Lightning payment term when previewing and generating the invoice", async () => {
    const { onPreview, onSubmit } = renderGenerateInvoiceModal({ clients: [lightningClient] });

    fireEvent.change(screen.getByLabelText("generate.lightningInvoiceExpiryLabel"), { target: { value: "3" } });
    expect(screen.getByText(/^generate\.lightningInvoiceExpiresOn .+/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });
    await waitFor(() => {
      expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ lightningInvoiceExpiryDays: 3 }));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.submitButton" }));
    });
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
        clientId: "client-alice",
        exchangeRate: 47183,
        lightningInvoiceExpiryDays: 3,
      }));
    });
  });

  it("keeps the preview when only the Lightning payment term changes", async () => {
    renderGenerateInvoiceModal({ clients: [lightningClient] });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });
    fireEvent.change(screen.getByLabelText("generate.lightningInvoiceExpiryLabel"), { target: { value: "30" } });

    expect(screen.getByText("generate.previewTitle")).toBeInTheDocument();
  });

  it("hides the Lightning payment term for bank transfer clients", async () => {
    const { onPreview } = renderGenerateInvoiceModal({ clients: [bankClient] });

    expect(screen.queryByLabelText("generate.lightningInvoiceExpiryLabel")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });
    await waitFor(() => {
      expect(onPreview).toHaveBeenCalledWith(expect.not.objectContaining({ lightningInvoiceExpiryDays: expect.anything() }));
    });
  });
});
