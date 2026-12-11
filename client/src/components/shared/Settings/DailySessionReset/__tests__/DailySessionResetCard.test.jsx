import { render, screen, act, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import * as authHook from "@/hooks/auth/useAuth";
import * as configurationsProvider from "@/providers/configurations/configurationsProvider";
import { I18nProvider } from "@i18n/I18nProvider";

import { DailySessionResetCard } from "../DailySessionResetCard";

jest.mock("@/hooks/usePermission", () => ({
  usePermission: () => true,
}));

jest.mock("@/lib/http", () => ({
  httpClient: jest.fn(),
  parseJsonResponse: jest.fn(),
}));

jest.mock("@heroui/react", () => ({
  ...jest.requireActual("@heroui/react"),
  addToast: jest.fn(),
  Select: ({ label: selectLabel, children: selectOptions, onChange: onSelectChange, selectedKeys: selectedHourKeys }) => (
    <select aria-label={selectLabel} onChange={onSelectChange} value={(selectedHourKeys && selectedHourKeys[0]) ?? ""}>
      {selectOptions}
    </select>
  ),
  SelectItem: ({ value: hourValue, children: hourLabel }) => <option value={hourValue}>{hourLabel}</option>,
}));

const { addToast } = jest.requireMock("@heroui/react");
const { httpClient, parseJsonResponse } = jest.requireMock("@/lib/http");

const mockUpdateConfig = jest.fn();
const aliceBusinessConfig = { businessName: "Alice Store", dailySessionResetHour: 6 };
const originalError = console.error;

beforeEach(() => {
  console.error = (...args) => {
    const message = typeof args[0] === "string" ? args[0] : String(args[0]);
    if (message.includes("Failed to update the daily session reset hour")) return;
    originalError.call(console, ...args);
  };
  jest.clearAllMocks();
  mockUpdateConfig.mockResolvedValue({ status: "ok" });
  jest.spyOn(configurationsProvider, "useConfigurations").mockReturnValue({
    config: aliceBusinessConfig,
    updateConfig: mockUpdateConfig,
    isLoading: false,
  });
  jest.spyOn(authHook, "useAuth").mockReturnValue({ user: { isAdmin: true } });
});

afterEach(() => {
  console.error = originalError;
  jest.restoreAllMocks();
});

async function changeResetHourAndSave(newHour) {
  const user = userEvent.setup();
  await act(async () => {
    render(
      <I18nProvider>
        <DailySessionResetCard />
      </I18nProvider>,
    );
  });

  fireEvent.change(screen.getByLabelText("cardDailySessionReset.label"), { target: { value: String(newHour) } });
  await user.click(screen.getByText("cardDailySessionReset.saveButton"));
}

async function openRevokeSessionsModalAndConfirm(currentUserPin) {
  const user = userEvent.setup();
  await act(async () => {
    render(
      <I18nProvider>
        <DailySessionResetCard />
      </I18nProvider>,
    );
  });

  await user.click(screen.getByText("cardDailySessionReset.revokeSessionsButton"));
  fireEvent.change(screen.getByLabelText("cardDailySessionReset.currentUserPinLabel"), { target: { value: currentUserPin } });
  await user.click(screen.getByText("cardDailySessionReset.revokeSessionsConfirmButton"));
}

describe("DailySessionResetCard", () => {
  it("shows the currently configured reset hour", async () => {
    await act(async () => {
      render(
        <I18nProvider>
          <DailySessionResetCard />
        </I18nProvider>,
      );
    });

    expect(screen.getByLabelText("cardDailySessionReset.label")).toHaveValue("6");
  });

  it("saves the daily session reset hour in the business configuration and confirms it", async () => {
    await changeResetHourAndSave(7);

    await waitFor(() => {
      expect(mockUpdateConfig).toHaveBeenCalledWith({ ...aliceBusinessConfig, dailySessionResetHour: 7 });
      expect(addToast).toHaveBeenCalledWith({
        title: "cardDailySessionReset.successTitle",
        description: "cardDailySessionReset.successDescription",
        color: "success",
      });
    });
  });

  it("shows an error toast when the daily session reset hour update fails", async () => {
    mockUpdateConfig.mockRejectedValueOnce(new Error("request failed"));

    await changeResetHourAndSave(7);

    await waitFor(() => {
      expect(addToast).toHaveBeenCalledWith({
        title: "cardDailySessionReset.errorTitle",
        description: "cardDailySessionReset.errorDescription",
        color: "danger",
      });
    });
  });

  it("does not show the revoke-sessions button for a non-admin user", async () => {
    jest.spyOn(authHook, "useAuth").mockReturnValue({ user: { isAdmin: false } });

    await act(async () => {
      render(
        <I18nProvider>
          <DailySessionResetCard />
        </I18nProvider>,
      );
    });

    expect(screen.queryByText("cardDailySessionReset.revokeSessionsButton")).not.toBeInTheDocument();
  });

  it("revokes all sessions and shows a success toast", async () => {
    httpClient.mockResolvedValueOnce({ ok: true });
    const onAuthExpired = jest.fn();
    window.addEventListener("auth:expired", onAuthExpired);

    try {
      await openRevokeSessionsModalAndConfirm("1234");

      await waitFor(() => {
        expect(httpClient).toHaveBeenCalledWith("/auth/revoke-all-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentUserPin: "1234" }),
          skipForbiddenRedirect: true,
        });
        expect(addToast).toHaveBeenCalledWith({
          title: "cardDailySessionReset.revokeSessionsSuccessTitle",
          description: "cardDailySessionReset.revokeSessionsSuccessDescription",
          color: "success",
        });
        expect(onAuthExpired).toHaveBeenCalledTimes(1);
      });
    } finally {
      window.removeEventListener("auth:expired", onAuthExpired);
    }
  });

  it("shows an incorrect-PIN toast when the server rejects the current PIN", async () => {
    httpClient.mockResolvedValueOnce({ ok: false, status: 403 });
    parseJsonResponse.mockResolvedValueOnce({ message: "Current PIN is incorrect" });

    await openRevokeSessionsModalAndConfirm("0000");

    await waitFor(() => {
      expect(addToast).toHaveBeenCalledWith({
        title: "cardDailySessionReset.currentUserPinIncorrectTitle",
        description: "cardDailySessionReset.currentUserPinIncorrectDescription",
        color: "danger",
      });
    });
  });
});
