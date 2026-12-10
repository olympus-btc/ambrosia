import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { getBackupAutomationStatus, updateBackupAutomationSettings } from "@/services/backupAutomationService";
import { downloadMostRecentAutomaticBackup } from "@/services/backupService";
import { I18nProvider } from "@i18n/I18nProvider";

import { BackupAutomationCard } from "../BackupAutomationCard";

jest.mock("@/hooks/usePermission", () => ({
  usePermission: () => true,
}));

jest.mock("@/services/backupAutomationService", () => ({
  getBackupAutomationStatus: jest.fn(),
  updateBackupAutomationSettings: jest.fn(),
}));

jest.mock("@/services/backupService", () => ({
  downloadMostRecentAutomaticBackup: jest.fn(),
}));

jest.mock("@components/auth/WalletGuard", () => function MockWalletGuard({ onAuthorized, onCancel }) {
  return (
    <div data-testid="wallet-guard">
      <button type="button" data-testid="guard-confirm" onClick={() => onAuthorized("wallet-password")}>confirm</button>
      <button type="button" data-testid="guard-cancel" onClick={onCancel}>cancel</button>
    </div>
  );
},
);

jest.mock("@heroui/react", () => {
  const { Children } = jest.requireActual("react");
  return {
    addToast: jest.fn(),
    Button: ({ onPress, children, isLoading, isDisabled }) => (
      <button type="button" disabled={isLoading || isDisabled} onClick={onPress}>{children}</button>
    ),
    Card: ({ children }) => <div>{children}</div>,
    CardHeader: ({ children }) => <div>{children}</div>,
    CardBody: ({ children }) => <div>{children}</div>,
    Select: ({ label, selectedKeys, onChange, children, isDisabled }) => (
      <select aria-label={label} value={selectedKeys?.[0] ?? ""} onChange={onChange} disabled={isDisabled}>
        {Children.map(children, (selectItemElement) => (
          <option value={selectItemElement.key}>{selectItemElement.props.children}</option>
        ))}
      </select>
    ),
    SelectItem: ({ children }) => children,
    Switch: ({ isSelected, onValueChange, children, isDisabled }) => (
      <label>
        <input
          type="checkbox"
          checked={isSelected}
          disabled={isDisabled}
          onChange={(switchChangeEvent) => onValueChange(switchChangeEvent.target.checked)}
        />
        {children}
      </label>
    ),
  };
});

const { addToast } = jest.requireMock("@heroui/react");

const disabledBackupAutomationStatus = {
  enabled: false,
  cadenceDays: 1,
  lastSuccessfulBackupAt: null,
  lastAttemptAt: null,
  lastFailureReason: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  getBackupAutomationStatus.mockResolvedValue(disabledBackupAutomationStatus);
});

async function renderBackupAutomationCard() {
  await act(async () => {
    render(
      <I18nProvider>
        <BackupAutomationCard />
      </I18nProvider>,
    );
  });
}

describe("BackupAutomationCard", () => {
  it("shows the currently loaded settings once loaded", async () => {
    getBackupAutomationStatus.mockResolvedValue({
      enabled: true,
      cadenceDays: 7,
      lastSuccessfulBackupAt: new Date("2026-12-01T10:00:00.000Z").getTime(),
      lastAttemptAt: new Date("2026-12-01T10:00:00.000Z").getTime(),
      lastFailureReason: null,
    });

    await renderBackupAutomationCard();

    expect(screen.getByLabelText("cardBackupAutomation.enableLabel")).toBeChecked();
    expect(screen.getByLabelText("cardBackupAutomation.cadenceLabel")).toHaveValue("7");
  });

  it("disables the cadence select until automatic backups are enabled", async () => {
    await renderBackupAutomationCard();

    expect(screen.getByLabelText("cardBackupAutomation.cadenceLabel")).toBeDisabled();

    fireEvent.click(screen.getByLabelText("cardBackupAutomation.enableLabel"));

    expect(screen.getByLabelText("cardBackupAutomation.cadenceLabel")).not.toBeDisabled();
  });

  it("shows the last failure reason when the last attempt failed", async () => {
    getBackupAutomationStatus.mockResolvedValue({
      ...disabledBackupAutomationStatus,
      enabled: true,
      lastFailureReason: "Disk is full",
    });

    await renderBackupAutomationCard();

    expect(screen.getByText(/cardBackupAutomation.lastFailureLabel.*Disk is full/)).toBeInTheDocument();
  });

  it("saves the settings after confirming the wallet guard", async () => {
    updateBackupAutomationSettings.mockResolvedValue({ ...disabledBackupAutomationStatus, enabled: true, cadenceDays: 7 });
    const user = userEvent.setup();

    await renderBackupAutomationCard();

    fireEvent.click(screen.getByLabelText("cardBackupAutomation.enableLabel"));
    fireEvent.change(screen.getByLabelText("cardBackupAutomation.cadenceLabel"), { target: { value: "7" } });
    await user.click(screen.getByText("cardBackupAutomation.saveButton"));
    expect(screen.getByTestId("wallet-guard")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("guard-confirm"));
    });

    expect(updateBackupAutomationSettings).toHaveBeenCalledWith({
      enabled: true,
      cadenceDays: 7,
      rolePassword: "wallet-password",
    });
    expect(addToast).toHaveBeenCalledWith({
      title: "cardBackupAutomation.successTitle",
      description: "cardBackupAutomation.successDescription",
      color: "success",
    });
  });

  it("shows an error toast when saving the settings fails", async () => {
    updateBackupAutomationSettings.mockRejectedValueOnce(new Error("request failed"));
    const user = userEvent.setup();

    await renderBackupAutomationCard();

    fireEvent.click(screen.getByLabelText("cardBackupAutomation.enableLabel"));
    await user.click(screen.getByText("cardBackupAutomation.saveButton"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("guard-confirm"));
    });

    expect(addToast).toHaveBeenCalledWith({
      title: "cardBackupAutomation.errorTitle",
      description: "cardBackupAutomation.errorDescription",
      color: "danger",
    });
  });

  it("hides the wallet guard without saving when cancelled, and reverts the draft changes", async () => {
    const user = userEvent.setup();

    await renderBackupAutomationCard();

    fireEvent.click(screen.getByLabelText("cardBackupAutomation.enableLabel"));
    await user.click(screen.getByText("cardBackupAutomation.saveButton"));
    fireEvent.click(screen.getByTestId("guard-cancel"));

    expect(screen.queryByTestId("wallet-guard")).not.toBeInTheDocument();
    expect(updateBackupAutomationSettings).not.toHaveBeenCalled();
    expect(screen.getByLabelText("cardBackupAutomation.enableLabel")).not.toBeChecked();
  });

  it("does not show a download button when no automatic backup has completed yet", async () => {
    await renderBackupAutomationCard();

    expect(screen.queryByText("cardBackupAutomation.downloadLatestButton")).not.toBeInTheDocument();
  });

  it("shows a download button once a backup has completed", async () => {
    getBackupAutomationStatus.mockResolvedValue({
      ...disabledBackupAutomationStatus,
      enabled: true,
      lastSuccessfulBackupAt: new Date("2026-12-01T10:00:00.000Z").getTime(),
    });

    await renderBackupAutomationCard();

    expect(screen.getByText("cardBackupAutomation.downloadLatestButton")).toBeInTheDocument();
  });

  it("downloads the most recent backup after confirming the wallet guard", async () => {
    getBackupAutomationStatus.mockResolvedValue({
      ...disabledBackupAutomationStatus,
      enabled: true,
      lastSuccessfulBackupAt: new Date("2026-12-01T10:00:00.000Z").getTime(),
    });
    downloadMostRecentAutomaticBackup.mockResolvedValue(undefined);

    await renderBackupAutomationCard();

    fireEvent.click(screen.getByText("cardBackupAutomation.downloadLatestButton"));
    expect(screen.getByTestId("wallet-guard")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("guard-confirm"));
    });

    expect(downloadMostRecentAutomaticBackup).toHaveBeenCalledWith("wallet-password");
    expect(addToast).toHaveBeenCalledWith({
      title: "cardBackupAutomation.downloadSuccessTitle",
      description: "cardBackupAutomation.downloadSuccessDescription",
      color: "success",
    });
  });

  it("shows an error toast when downloading the most recent backup fails", async () => {
    getBackupAutomationStatus.mockResolvedValue({
      ...disabledBackupAutomationStatus,
      enabled: true,
      lastSuccessfulBackupAt: new Date("2026-12-01T10:00:00.000Z").getTime(),
    });
    downloadMostRecentAutomaticBackup.mockRejectedValue(new Error("request failed"));

    await renderBackupAutomationCard();

    fireEvent.click(screen.getByText("cardBackupAutomation.downloadLatestButton"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("guard-confirm"));
    });

    expect(addToast).toHaveBeenCalledWith({
      title: "cardBackupAutomation.errorTitle",
      description: "cardBackupAutomation.downloadErrorDescription",
      color: "danger",
    });
  });

  it("hides the wallet guard without downloading when cancelled", async () => {
    getBackupAutomationStatus.mockResolvedValue({
      ...disabledBackupAutomationStatus,
      enabled: true,
      lastSuccessfulBackupAt: new Date("2026-12-01T10:00:00.000Z").getTime(),
    });

    await renderBackupAutomationCard();

    fireEvent.click(screen.getByText("cardBackupAutomation.downloadLatestButton"));
    fireEvent.click(screen.getByTestId("guard-cancel"));

    expect(screen.queryByTestId("wallet-guard")).not.toBeInTheDocument();
    expect(downloadMostRecentAutomaticBackup).not.toHaveBeenCalled();
  });
});
