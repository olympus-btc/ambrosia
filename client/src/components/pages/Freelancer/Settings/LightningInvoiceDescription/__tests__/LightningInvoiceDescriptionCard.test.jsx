import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { usePermission } from "@/hooks/usePermission";
import { useConfigurations } from "@/providers/configurations/configurationsProvider";
import { DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE } from "@components/pages/Freelancer/LightningInvoiceDescription";

import { LightningInvoiceDescriptionCard } from "../LightningInvoiceDescriptionCard";

jest.mock("next-intl", () => ({
  useTranslations: () => (translationKey) => translationKey,
}));

jest.mock("@/hooks/usePermission", () => ({ usePermission: jest.fn() }));

jest.mock("@/providers/configurations/configurationsProvider", () => ({ useConfigurations: jest.fn() }));

jest.mock("@components/shared/TemplateVariables", () => ({
  ...jest.requireActual("@components/shared/TemplateVariables"),
  VariablePicker: ({ onSelect, onDeselect }) => (
    <>
      <button type="button" onClick={() => onSelect("{{invoice.total}}")}>insert total</button>
      <button type="button" onClick={() => onDeselect("{{client.name}}")}>remove client</button>
    </>
  ),
}));

jest.mock("@heroui/react", () => ({
  ...jest.requireActual("@heroui/react"),
  addToast: jest.fn(),
  Select: ({ label: selectLabel, children: selectOptions, onChange: onSelectChange, selectedKeys, isDisabled }) => (
    <select aria-label={selectLabel} value={selectedKeys[0]} onChange={onSelectChange} disabled={isDisabled}>
      {selectOptions}
    </select>
  ),
  SelectItem: ({ value: optionValue, children: optionLabel }) => <option value={optionValue}>{optionLabel}</option>,
}));

const { addToast } = jest.requireMock("@heroui/react");

const mockUpdateConfig = jest.fn();
const savedBusinessConfig = {
  businessName: "Alice Freelance",
  lightningInvoiceDescriptionTemplate: "Work for {{client.name}}",
  lightningInvoiceDescriptionDateFormat: "YEAR_MONTH_DAY",
};

function renderDescriptionCard({ config = savedBusinessConfig, canUpdateSettings = true } = {}) {
  usePermission.mockReturnValue(canUpdateSettings);
  useConfigurations.mockReturnValue({ config, updateConfig: mockUpdateConfig, isLoading: false });
  render(<LightningInvoiceDescriptionCard />);
}

const templateInput = () => screen.getByLabelText("cardLightningInvoiceDescription.label");
const dateFormatSelect = () => screen.getByLabelText("cardLightningInvoiceDescription.dateFormatLabel");
const saveButton = () => screen.getByRole("button", { name: "cardLightningInvoiceDescription.saveButton" });
const restoreButton = () => screen.getByRole("button", { name: "cardLightningInvoiceDescription.restoreButton" });

describe("LightningInvoiceDescriptionCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateConfig.mockResolvedValue({ status: "ok" });
  });

  it("shows the saved format and keeps saving disabled without changes", () => {
    renderDescriptionCard();

    expect(templateInput()).toHaveValue("Work for {{client.name}}");
    expect(dateFormatSelect()).toHaveValue("YEAR_MONTH_DAY");
    expect(screen.getByText("Work for Acme")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it("shows the default format when nothing is configured", () => {
    renderDescriptionCard({ config: { businessName: "Alice Freelance" } });

    expect(templateInput()).toHaveValue(DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE);
    expect(screen.getByText("Alice Freelance 2026-000012 (07/12/2026 - 11/12/2026)")).toBeInTheDocument();
    expect(restoreButton()).toBeDisabled();
  });

  it("saves the edited format and date format", async () => {
    renderDescriptionCard();

    fireEvent.change(templateInput(), { target: { value: " {{invoice.number}} " } });
    fireEvent.change(dateFormatSelect(), { target: { value: "MONTH_DAY_YEAR" } });
    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(mockUpdateConfig).toHaveBeenCalledWith({
        ...savedBusinessConfig,
        lightningInvoiceDescriptionTemplate: "{{invoice.number}}",
        lightningInvoiceDescriptionDateFormat: "MONTH_DAY_YEAR",
      });
      expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ color: "success" }));
    });
  });

  it("inserts and removes variables", () => {
    renderDescriptionCard();

    fireEvent.click(screen.getByText("insert total"));
    expect(templateInput()).toHaveValue("Work for {{client.name}} {{invoice.total}}");

    fireEvent.click(screen.getByText("remove client"));
    expect(templateInput()).toHaveValue("Work for {{invoice.total}}");
  });

  it("restores the default format", () => {
    renderDescriptionCard();

    fireEvent.click(restoreButton());

    expect(templateInput()).toHaveValue(DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE);
    expect(dateFormatSelect()).toHaveValue("DAY_MONTH_YEAR");
    expect(saveButton()).toBeEnabled();
  });

  it("does not save an empty format", () => {
    renderDescriptionCard();

    fireEvent.change(templateInput(), { target: { value: "   " } });

    expect(saveButton()).toBeDisabled();
  });

  it("warns when the description will be shortened", () => {
    renderDescriptionCard();

    fireEvent.change(templateInput(), { target: { value: "a".repeat(129) } });

    expect(screen.getByText("129/128")).toBeInTheDocument();
    expect(screen.getByText("truncatedWarning")).toBeInTheDocument();
  });

  it("is read only without permission to update settings", () => {
    renderDescriptionCard({ canUpdateSettings: false });

    expect(templateInput()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "cardLightningInvoiceDescription.saveButton" })).not.toBeInTheDocument();
  });

  it("shows an error toast when saving fails", async () => {
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockUpdateConfig.mockRejectedValueOnce(new Error("request failed"));
    renderDescriptionCard();

    fireEvent.change(templateInput(), { target: { value: "{{invoice.number}}" } });
    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ color: "danger" }));
    });
    consoleErrorSpy.mockRestore();
  });
});
