import { render, screen, act, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import * as configurationsProvider from "@/providers/configurations/configurationsProvider";
import { I18nProvider } from "@i18n/I18nProvider";

import { LightningInvoiceExpiryCard } from "../LightningInvoiceExpiryCard";

jest.mock("@/hooks/usePermission", () => ({
  usePermission: () => true,
}));

jest.mock("@heroui/react", () => ({
  ...jest.requireActual("@heroui/react"),
  addToast: jest.fn(),
  Select: ({
    label: selectLabel,
    children: selectOptions,
    description: selectDescription,
    onChange: onSelectChange,
    selectedKeys: selectedExpiryDaysKeys,
  }) => (
    <>
      <select aria-label={selectLabel} onChange={onSelectChange} value={(selectedExpiryDaysKeys && selectedExpiryDaysKeys[0]) ?? ""}>
        {selectOptions}
      </select>
      {selectDescription && <p>{selectDescription}</p>}
    </>
  ),
  SelectItem: ({ value: expiryDaysValue, children: expiryDaysLabel }) => <option value={expiryDaysValue}>{expiryDaysLabel}</option>,
}));

const { addToast } = jest.requireMock("@heroui/react");

const mockUpdateConfig = jest.fn();
const aliceBusinessConfig = { businessName: "Alice Freelance", lightningInvoiceExpiryDays: 7 };
const originalConsoleError = console.error;

beforeEach(() => {
  console.error = (...consoleErrorArguments) => {
    const consoleErrorMessage = String(consoleErrorArguments[0]);
    if (consoleErrorMessage.includes("Failed to update the lightning invoice expiry")) return;
    originalConsoleError.call(console, ...consoleErrorArguments);
  };
  jest.clearAllMocks();
  mockUpdateConfig.mockResolvedValue({ status: "ok" });
  jest.spyOn(configurationsProvider, "useConfigurations").mockReturnValue({
    config: aliceBusinessConfig,
    updateConfig: mockUpdateConfig,
    isLoading: false,
  });
});

afterEach(() => {
  console.error = originalConsoleError;
  jest.restoreAllMocks();
});

async function renderLightningInvoiceExpiryCard() {
  await act(async () => {
    render(
      <I18nProvider>
        <LightningInvoiceExpiryCard />
      </I18nProvider>,
    );
  });
}

async function changeExpiryDaysAndSave(newExpiryDays) {
  const user = userEvent.setup();
  await renderLightningInvoiceExpiryCard();

  fireEvent.change(screen.getByLabelText("cardLightningInvoiceExpiry.label"), { target: { value: String(newExpiryDays) } });
  await user.click(screen.getByText("cardLightningInvoiceExpiry.saveButton"));
}

describe("LightningInvoiceExpiryCard", () => {
  it("shows the currently configured payment term", async () => {
    await renderLightningInvoiceExpiryCard();

    expect(screen.getByLabelText("cardLightningInvoiceExpiry.label")).toHaveValue("7");
  });

  it("labels each payment term option with its number of days", async () => {
    await renderLightningInvoiceExpiryCard();

    expect(screen.getByRole("option", { name: "1 cardLightningInvoiceExpiry.singleDayUnit" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "30 cardLightningInvoiceExpiry.multipleDaysUnit" })).toBeInTheDocument();
  });

  it("falls back to seven days when the business configuration has no payment term", async () => {
    configurationsProvider.useConfigurations.mockReturnValue({
      config: { businessName: "Alice Freelance" },
      updateConfig: mockUpdateConfig,
      isLoading: false,
    });

    await renderLightningInvoiceExpiryCard();

    expect(screen.getByLabelText("cardLightningInvoiceExpiry.label")).toHaveValue("7");
  });

  it("warns about the locked Bitcoin rate when a long payment term is selected", async () => {
    await renderLightningInvoiceExpiryCard();

    expect(screen.queryByText("cardLightningInvoiceExpiry.longExpiryWarning")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("cardLightningInvoiceExpiry.label"), { target: { value: "30" } });

    expect(screen.getByText("cardLightningInvoiceExpiry.longExpiryWarning")).toBeInTheDocument();
  });

  it("saves the payment term in the business configuration and confirms it", async () => {
    await changeExpiryDaysAndSave(14);

    await waitFor(() => {
      expect(mockUpdateConfig).toHaveBeenCalledWith({ ...aliceBusinessConfig, lightningInvoiceExpiryDays: 14 });
      expect(addToast).toHaveBeenCalledWith({
        title: "cardLightningInvoiceExpiry.successTitle",
        description: "cardLightningInvoiceExpiry.successDescription",
        color: "success",
      });
    });
  });

  it("shows an error toast when the payment term update fails", async () => {
    mockUpdateConfig.mockRejectedValueOnce(new Error("request failed"));

    await changeExpiryDaysAndSave(14);

    await waitFor(() => {
      expect(addToast).toHaveBeenCalledWith({
        title: "cardLightningInvoiceExpiry.errorTitle",
        description: "cardLightningInvoiceExpiry.errorDescription",
        color: "danger",
      });
    });
  });
});
