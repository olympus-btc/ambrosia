import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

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

let mockRenderedPeriodErrorMessage;
let mockRenderedPeriodCalendarProps;
const mockRenderedSelectErrorMessages = {};

jest.mock("@heroui/react", () => ({
  Button: ({ children: buttonLabel, isDisabled, onPress, type: buttonType = "button", form: formIdentifier }) => (
    <button type={buttonType} form={formIdentifier} disabled={isDisabled} onClick={onPress}>{buttonLabel}</button>
  ),
  DateRangePicker: ({
    label: periodRangeLabel,
    value: periodRangeValue,
    onChange: onPeriodRangeChange,
    errorMessage: periodErrorMessage,
    calendarProps: periodCalendarProps,
  }) => {
    mockRenderedPeriodErrorMessage = periodErrorMessage;
    mockRenderedPeriodCalendarProps = periodCalendarProps;
    return (
      <input
        aria-label={periodRangeLabel}
        value={periodRangeValue ? `${periodRangeValue.start}/${periodRangeValue.end}` : ""}
        onChange={(periodRangeChangeEvent) => {
          const [periodStart, periodEnd] = periodRangeChangeEvent.target.value.split("/");
          const { parseDate: parseCalendarDate } = jest.requireActual("@internationalized/date");
          onPeriodRangeChange(
            periodStart && periodEnd ? { start: parseCalendarDate(periodStart), end: parseCalendarDate(periodEnd) } : null,
          );
        }}
      />
    );
  },
  Textarea: ({ label: inputLabel, value: inputValue, onChange: onInputChange, onKeyDown: onInputKeyDown, placeholder, maxLength }) => (
    <textarea
      aria-label={inputLabel}
      value={inputValue}
      onChange={onInputChange}
      onKeyDown={onInputKeyDown}
      placeholder={placeholder}
      maxLength={maxLength}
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
    errorMessage: selectErrorMessage,
    onSelectionChange: onSelectOptionChange,
    selectedKeys: selectedOptionKeys,
  }) => {
    mockRenderedSelectErrorMessages[selectLabel] = selectErrorMessage;
    return (
      <>
        <select
          aria-label={selectLabel}
          value={selectedOptionKeys?.[0] ?? ""}
          onChange={(selectChangeEvent) => onSelectOptionChange(new Set([selectChangeEvent.target.value]))}
        >
          {selectOptions.map((selectOption) => (
            <option key={selectOption.key} value={selectOption.key}>{selectOption.props.children}</option>
          ))}
        </select>
        {selectDescription && <p>{selectDescription}</p>}
      </>
    );
  },
  SelectItem: ({ children: selectOptionLabel }) => selectOptionLabel,
}));

const lightningClient = { id: "client-alice", name: "Alice", paymentMethod: "lightning", currencyId: "currency-usd" };
const bankClient = { id: "client-bob", name: "Bob", paymentMethod: "bank", currencyId: "currency-usd" };
const currencies = [{ id: "currency-usd", acronym: "USD" }];
const bankPayoutAccount = { id: "payout-bob", type: "bank", accountHolder: "Bob" };
const invoicePreview = { lineItems: [], totalCents: 10000, currencyAcronym: "USD" };

function renderGenerateInvoiceModal({
  clients = [lightningClient],
  onPreview = jest.fn().mockResolvedValue(invoicePreview),
  onSubmit = jest.fn().mockResolvedValue({}),
} = {}) {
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
  return { onPreview, onSubmit };
}

function selectBillingPeriod(billingPeriodRange) {
  fireEvent.change(screen.getByLabelText("generate.periodLabel"), { target: { value: billingPeriodRange } });
}

describe("GenerateInvoiceModal billing period", () => {
  it("asks for the billing period with a single date range picker", () => {
    renderGenerateInvoiceModal();

    expect(screen.getByLabelText("generate.periodLabel")).toBeInTheDocument();
    expect(screen.queryByLabelText("generate.periodStartLabel")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("generate.periodEndLabel")).not.toBeInTheDocument();
  });

  it("keeps the preview disabled until a billing period is selected", () => {
    renderGenerateInvoiceModal();

    expect(screen.getByRole("button", { name: "generate.previewButton" })).toBeDisabled();

    selectBillingPeriod("2026-11-30/2026-12-04");

    expect(screen.getByRole("button", { name: "generate.previewButton" })).toBeEnabled();
  });

  it("sends the selected billing period as the invoice period start and end", async () => {
    const { onPreview } = renderGenerateInvoiceModal();

    selectBillingPeriod("2026-11-30/2026-12-04");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });

    await waitFor(() => {
      expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({
        clientId: "client-alice",
        periodStart: "2026-11-30",
        periodEnd: "2026-12-04",
      }));
    });
  });

  it("clears the preview when the billing period changes", async () => {
    renderGenerateInvoiceModal();

    selectBillingPeriod("2026-11-30/2026-12-04");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });
    expect(screen.getByText("generate.previewTitle")).toBeInTheDocument();

    selectBillingPeriod("2026-12-07/2026-12-11");

    expect(screen.queryByText("generate.previewTitle")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "generate.previewButton" })).toBeEnabled();
  });

  it("shows a translated message instead of the browser one when the billing period is missing", () => {
    renderGenerateInvoiceModal();

    const missingPeriodMessage = mockRenderedPeriodErrorMessage({
      isInvalid: true,
      validationDetails: { valueMissing: true },
      validationErrors: ["Please fill out this field."],
    });

    expect(missingPeriodMessage).toBe("generate.periodRequired");
  });

  it("shows a translated message instead of the browser one when the client is missing", () => {
    renderGenerateInvoiceModal();

    const missingClientMessage = mockRenderedSelectErrorMessages["generate.clientLabel"]({
      isInvalid: true,
      validationDetails: { valueMissing: true },
      validationErrors: ["Please fill out this field."],
    });

    expect(missingClientMessage).toBe("generate.clientRequired");
  });

  it("keeps the picker validation message for other billing period errors", () => {
    renderGenerateInvoiceModal();

    const pickerValidationMessage = mockRenderedPeriodErrorMessage({
      isInvalid: true,
      validationDetails: { valueMissing: false, customError: true },
      validationErrors: ["La fecha de fin no puede ser anterior a la de inicio."],
    });

    expect(pickerValidationMessage).toBe("La fecha de fin no puede ser anterior a la de inicio.");
  });

  it("highlights today in the billing period calendar", () => {
    renderGenerateInvoiceModal();

    expect(mockRenderedPeriodCalendarProps.classNames.cellButton).toContain("data-[today=true]:ring-primary");
  });

  it("disables the preview again when the billing period is cleared", () => {
    renderGenerateInvoiceModal();

    selectBillingPeriod("2026-11-30/2026-12-04");
    selectBillingPeriod("");

    expect(screen.getByRole("button", { name: "generate.previewButton" })).toBeDisabled();
  });
});

describe("GenerateInvoiceModal Lightning payment term", () => {
  it("pre-fills the Lightning payment term from the business configuration", () => {
    renderGenerateInvoiceModal();
    selectBillingPeriod("2026-11-01/2026-11-30");

    expect(screen.getByLabelText("generate.lightningInvoiceExpiryLabel")).toHaveValue("14");
    expect(screen.getByText("generate.lightningInvoiceLongExpiryWarning")).toBeInTheDocument();
    expect(screen.getByText(
      /^generate\.lightningInvoiceExpirySummary .+ \(14 generate\.lightningInvoiceExpiryMultipleDaysUnit\)$/,
    )).toBeInTheDocument();
  });

  it("sends the selected Lightning payment term when previewing and generating the invoice", async () => {
    const { onPreview, onSubmit } = renderGenerateInvoiceModal();
    selectBillingPeriod("2026-11-01/2026-11-30");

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
    renderGenerateInvoiceModal();
    selectBillingPeriod("2026-11-01/2026-11-30");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });
    fireEvent.change(screen.getByLabelText("generate.lightningInvoiceExpiryLabel"), { target: { value: "30" } });

    expect(screen.getByText("generate.previewTitle")).toBeInTheDocument();
  });

  it("hides the Lightning payment term for bank transfer clients", async () => {
    const { onPreview } = renderGenerateInvoiceModal({ clients: [bankClient] });
    selectBillingPeriod("2026-11-01/2026-11-30");

    expect(screen.queryByLabelText("generate.lightningInvoiceExpiryLabel")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });
    await waitFor(() => {
      expect(onPreview).toHaveBeenCalledWith(expect.not.objectContaining({ lightningInvoiceExpiryDays: expect.anything() }));
    });
  });
});

describe("GenerateInvoiceModal lightning invoice description", () => {
  const previewWithDescription = { ...invoicePreview, lightningInvoiceDescription: "Alice Freelance 2026-000012" };
  const descriptionInput = () => screen.getByLabelText("generate.lightningInvoiceDescriptionLabel");

  async function previewInvoice(modalOptions) {
    const invoiceHandlers = renderGenerateInvoiceModal(modalOptions);
    selectBillingPeriod("2026-11-30/2026-12-04");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });
    return invoiceHandlers;
  }

  async function generateInvoice() {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.submitButton" }));
    });
  }

  it("offers the resolved description for editing once the invoice is previewed", async () => {
    renderGenerateInvoiceModal();
    expect(screen.queryByLabelText("generate.lightningInvoiceDescriptionLabel")).not.toBeInTheDocument();
    cleanup();

    await previewInvoice({ onPreview: jest.fn().mockResolvedValue(previewWithDescription) });

    expect(descriptionInput()).toHaveValue("Alice Freelance 2026-000012");
    expect(descriptionInput()).toHaveAttribute("maxlength", "128");
  });

  it("does not offer a description when the preview has none", async () => {
    await previewInvoice({ clients: [bankClient] });

    expect(screen.queryByLabelText("generate.lightningInvoiceDescriptionLabel")).not.toBeInTheDocument();
  });

  it("generates the invoice with the edited description", async () => {
    const { onSubmit } = await previewInvoice({ onPreview: jest.fn().mockResolvedValue(previewWithDescription) });

    fireEvent.change(descriptionInput(), { target: { value: " Logo redesign " } });
    await generateInvoice();

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ lightningInvoiceDescription: "Logo redesign" }));
  });

  it.each(["Alice Freelance 2026-000012", "   "])("keeps the configured format when the description is %p", async (description) => {
    const { onSubmit } = await previewInvoice({ onPreview: jest.fn().mockResolvedValue(previewWithDescription) });

    fireEvent.change(descriptionInput(), { target: { value: description } });
    await generateInvoice();

    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("lightningInvoiceDescription");
  });

  it("keeps a pasted description in a single line", async () => {
    await previewInvoice({ onPreview: jest.fn().mockResolvedValue(previewWithDescription) });

    fireEvent.change(descriptionInput(), { target: { value: "Logo\n redesign" } });

    expect(descriptionInput()).toHaveValue("Logo redesign");
  });

  it("does not generate the invoice when pressing Enter in the description", async () => {
    await previewInvoice({ onPreview: jest.fn().mockResolvedValue(previewWithDescription) });

    expect(fireEvent.keyDown(descriptionInput(), { key: "Enter" })).toBe(false);
  });
});
