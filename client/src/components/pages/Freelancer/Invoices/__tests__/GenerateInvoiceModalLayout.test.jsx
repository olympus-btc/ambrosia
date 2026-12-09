import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import { GenerateInvoiceModal } from "../GenerateInvoiceModal";

jest.mock("next-intl", () => ({
  useTranslations: () => (translationKey) => translationKey,
}));

jest.mock("@/components/hooks/useBitcoinPrice", () => ({
  useBitcoinPrice: () => ({ currentRate: 47183, isLoading: false }),
}));

jest.mock("@/providers/configurations/configurationsProvider", () => ({
  useConfigurations: () => ({
    config: { lightningInvoiceExpiryDays: 14 },
  }),
}));

let mockRenderedModalProps;

jest.mock("@heroui/react", () => ({
  Button: ({ children: buttonLabel, isDisabled, onPress, type: buttonType = "button", form: formIdentifier }) => (
    <button type={buttonType} form={formIdentifier} disabled={isDisabled} onClick={onPress}>{buttonLabel}</button>
  ),
  DateRangePicker: ({ label: periodRangeLabel, value: periodRangeValue, onChange: onPeriodRangeChange }) => (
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
  ),
  Modal: ({ children: modalContent, isOpen, ...modalProps }) => {
    mockRenderedModalProps = modalProps;
    return isOpen ? <div role="dialog">{modalContent}</div> : null;
  },
  ModalBody: ({ children: modalBodyContent }) => <section aria-label="modal body">{modalBodyContent}</section>,
  ModalContent: ({ children: modalSections }) => <div>{modalSections}</div>,
  ModalFooter: ({ children: modalFooterActions }) => <footer>{modalFooterActions}</footer>,
  ModalHeader: ({ children: modalTitle }) => <h2>{modalTitle}</h2>,
  Select: ({ label: selectLabel, children: selectOptions, selectedKeys: selectedOptionKeys }) => (
    <select aria-label={selectLabel} value={selectedOptionKeys?.[0] ?? ""} onChange={() => {}}>
      {[].concat(selectOptions).flat().map((selectOption) => (
        <option key={selectOption.key} value={selectOption.key}>{selectOption.props.children}</option>
      ))}
    </select>
  ),
  SelectItem: ({ children: selectOptionLabel }) => selectOptionLabel,
}));

const PREVIEW_LINE_ITEM_COUNT = 30;

const lightningClient = { id: "client-alice", name: "Alice", paymentMethod: "lightning", currencyId: "currency-usd" };
const currencies = [{ id: "currency-usd", acronym: "USD" }];
const invoicePreviewWithManyTasks = {
  lineItems: Array.from({ length: PREVIEW_LINE_ITEM_COUNT }, (_, lineItemIndex) => ({
    projectId: "project-ambrosia",
    projectName: "Ambrosia",
    taskId: `task-${lineItemIndex}`,
    taskName: `Task ${lineItemIndex}`,
    quantityMinutes: 60,
    amountCents: 1000,
  })),
  totalCents: PREVIEW_LINE_ITEM_COUNT * 1000,
  currencyAcronym: "USD",
};

function renderGenerateInvoiceModal() {
  const onPreview = jest.fn().mockResolvedValue(invoicePreviewWithManyTasks);
  const onSubmit = jest.fn().mockResolvedValue({});
  render(
    <GenerateInvoiceModal
      clients={[lightningClient]}
      currencies={currencies}
      isOpen
      onClose={jest.fn()}
      onPreview={onPreview}
      onSubmit={onSubmit}
      payoutAccounts={[]}
    />,
  );
  return { onPreview, onSubmit };
}

function selectBillingPeriod() {
  fireEvent.change(screen.getByLabelText("generate.periodLabel"), { target: { value: "2026-12-07/2026-12-11" } });
}

describe("GenerateInvoiceModal layout", () => {
  it("caps the modal to the viewport without scrolling the whole modal", () => {
    renderGenerateInvoiceModal();

    expect(mockRenderedModalProps.scrollBehavior).toBeUndefined();
    expect(mockRenderedModalProps.classNames.base).toContain("max-h-[90dvh]");
    expect(mockRenderedModalProps.classNames.body).toContain("min-h-0");
  });

  it("scrolls only the preview line items and keeps the preview title and total visible", async () => {
    renderGenerateInvoiceModal();

    selectBillingPeriod();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });

    const previewLineItemList = await screen.findByRole("list", { name: "generate.previewTitle" });

    expect(previewLineItemList).toHaveClass("min-h-0", "overflow-y-auto");
    expect(within(previewLineItemList).getAllByRole("listitem")).toHaveLength(PREVIEW_LINE_ITEM_COUNT);
    expect(previewLineItemList).not.toContainElement(screen.getByText("generate.previewTitle"));
    expect(previewLineItemList).not.toContainElement(screen.getByText("total"));
  });

  it("keeps the footer actions outside the modal body", () => {
    renderGenerateInvoiceModal();

    const modalBody = screen.getByRole("region", { name: "modal body" });
    const previewButton = screen.getByRole("button", { name: "generate.previewButton" });

    expect(within(modalBody).queryByRole("button", { name: "generate.previewButton" })).not.toBeInTheDocument();
    expect(within(modalBody).queryByRole("button", { name: "generate.cancelButton" })).not.toBeInTheDocument();
    expect(previewButton.form).toBe(modalBody.querySelector("form"));
  });

  it("previews and generates a long invoice from the pinned footer", async () => {
    const { onPreview, onSubmit } = renderGenerateInvoiceModal();

    selectBillingPeriod();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generate.previewButton" }));
    });

    await waitFor(() => {
      expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({
        clientId: "client-alice",
        periodStart: "2026-12-07",
        periodEnd: "2026-12-11",
      }));
    });
    expect(screen.getAllByText("Ambrosia")).toHaveLength(PREVIEW_LINE_ITEM_COUNT);

    const submitButton = screen.getByRole("button", { name: "generate.submitButton" });
    expect(screen.getByRole("contentinfo")).toContainElement(submitButton);

    await act(async () => {
      fireEvent.click(submitButton);
    });

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ clientId: "client-alice" }));
    });
  });
});
