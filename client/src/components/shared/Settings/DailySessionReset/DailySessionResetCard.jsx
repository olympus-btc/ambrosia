"use client";

import { useEffect, useState } from "react";

import { addToast, Button, Card, CardBody, CardHeader, Select, SelectItem } from "@heroui/react";
import { useTranslations } from "next-intl";

import { buildParsedHttpError } from "@/components/pages/Store/utils/buildHttpError";
import {
  isAdminPrivilegesRequired,
  isCurrentUserPinIncorrect,
  resolveMutationErrorToast,
  translateToast,
} from "@/components/pages/Store/utils/mutationErrorToast";
import { useAuth } from "@/hooks/auth/useAuth";
import { usePermission } from "@/hooks/usePermission";
import { httpClient } from "@/lib/http";
import { useConfigurations } from "@/providers/configurations/configurationsProvider";

import { RevokeAllSessionsModal } from "./RevokeAllSessionsModal";

const DEFAULT_DAILY_SESSION_RESET_HOUR = 6;
const HOURS_OF_DAY = Array.from({ length: 24 }, (_, hour) => hour);

function formatHour(hour) {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function DailySessionResetCard() {
  const settingsTranslations = useTranslations("settings");
  const canUpdateSettings = usePermission({ allOf: ["settings_update"] });
  const { user } = useAuth();
  const isAdmin = user?.isAdmin || false;
  const { config: businessConfig, updateConfig, isLoading } = useConfigurations();
  const configuredHour = businessConfig?.dailySessionResetHour ?? DEFAULT_DAILY_SESSION_RESET_HOUR;
  const [draftHour, setDraftHour] = useState(configuredHour);
  const [isSavingHour, setIsSavingHour] = useState(false);
  const [isRevokeSessionsModalOpen, setIsRevokeSessionsModalOpen] = useState(false);
  const [revokeSessionsCurrentUserPin, setRevokeSessionsCurrentUserPin] = useState("");
  const [isRevokingSessions, setIsRevokingSessions] = useState(false);

  useEffect(() => {
    setDraftHour(configuredHour);
  }, [configuredHour]);

  const hasUnsavedHourChanges = draftHour !== configuredHour;

  const handleSave = async () => {
    if (!hasUnsavedHourChanges) return;
    setIsSavingHour(true);
    try {
      await updateConfig({ ...(businessConfig || {}), dailySessionResetHour: draftHour });
      addToast({
        title: settingsTranslations("cardDailySessionReset.successTitle"),
        description: settingsTranslations("cardDailySessionReset.successDescription"),
        color: "success",
      });
    } catch (updateConfigError) {
      console.error("Failed to update the daily session reset hour:", updateConfigError);
      addToast({
        title: settingsTranslations("cardDailySessionReset.errorTitle"),
        description: settingsTranslations("cardDailySessionReset.errorDescription"),
        color: "danger",
      });
    } finally {
      setIsSavingHour(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    setIsRevokingSessions(true);
    try {
      const revokeAllSessionsResponse = await httpClient("/auth/revoke-all-sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ currentUserPin: revokeSessionsCurrentUserPin }),
        skipForbiddenRedirect: true,
      });

      if (revokeAllSessionsResponse.ok === false) {
        throw await buildParsedHttpError(revokeAllSessionsResponse, "Error revoking sessions");
      }

      addToast({
        title: settingsTranslations("cardDailySessionReset.revokeSessionsSuccessTitle"),
        description: settingsTranslations("cardDailySessionReset.revokeSessionsSuccessDescription"),
        color: "success",
      });
      setIsRevokeSessionsModalOpen(false);
      setRevokeSessionsCurrentUserPin("");
      window.dispatchEvent(new Event("auth:expired"));
    } catch (revokeSessionsError) {
      addToast(
        resolveMutationErrorToast(
          revokeSessionsError,
          [
            {
              when: isAdminPrivilegesRequired,
              toast: translateToast(
                settingsTranslations,
                "cardDailySessionReset.adminRequiredTitle",
                "cardDailySessionReset.adminRequiredDescription",
                "warning",
              ),
            },
            {
              when: isCurrentUserPinIncorrect,
              toast: translateToast(
                settingsTranslations,
                "cardDailySessionReset.currentUserPinIncorrectTitle",
                "cardDailySessionReset.currentUserPinIncorrectDescription",
                "danger",
              ),
            },
          ],
          translateToast(
            settingsTranslations,
            "cardDailySessionReset.genericErrorTitle",
            "cardDailySessionReset.genericErrorDescription",
            "danger",
          ),
        ),
      );
    } finally {
      setIsRevokingSessions(false);
    }
  };

  return (
    <Card shadow="none" className="rounded-lg mb-6 p-6 shadow-lg">
      <CardHeader className="flex flex-col items-start pb-0">
        <h2 className="text-lg sm:text-xl xl:text-2xl font-semibold text-green-900">
          {settingsTranslations("cardDailySessionReset.title")}
        </h2>
      </CardHeader>

      <CardBody className="gap-4">
        <p className="text-sm text-gray-500">{settingsTranslations("cardDailySessionReset.description")}</p>

        <Select
          className="max-w-xs"
          label={settingsTranslations("cardDailySessionReset.label")}
          selectedKeys={[String(draftHour)]}
          onChange={(hourChangeEvent) => {
            if (hourChangeEvent.target.value) setDraftHour(Number(hourChangeEvent.target.value));
          }}
          isDisabled={!canUpdateSettings || isLoading || isSavingHour}
        >
          {HOURS_OF_DAY.map((hour) => (
            <SelectItem key={hour} value={hour}>
              {formatHour(hour)}
            </SelectItem>
          ))}
        </Select>

        {canUpdateSettings && (
          <div className="flex justify-end">
            <Button
              color="primary"
              size="sm"
              isLoading={isSavingHour}
              isDisabled={!hasUnsavedHourChanges || isLoading || isSavingHour}
              onPress={handleSave}
            >
              {settingsTranslations("cardDailySessionReset.saveButton")}
            </Button>
          </div>
        )}

        {isAdmin && (
          <div className="flex justify-end">
            <Button
              color="danger"
              size="sm"
              onPress={() => {
                setRevokeSessionsCurrentUserPin("");
                setIsRevokeSessionsModalOpen(true);
              }}
            >
              {settingsTranslations("cardDailySessionReset.revokeSessionsButton")}
            </Button>
          </div>
        )}
      </CardBody>

      <RevokeAllSessionsModal
        isOpen={isRevokeSessionsModalOpen}
        setIsOpen={setIsRevokeSessionsModalOpen}
        currentUserPin={revokeSessionsCurrentUserPin}
        setCurrentUserPin={setRevokeSessionsCurrentUserPin}
        isRevoking={isRevokingSessions}
        onConfirm={handleRevokeAllSessions}
      />
    </Card>
  );
}
