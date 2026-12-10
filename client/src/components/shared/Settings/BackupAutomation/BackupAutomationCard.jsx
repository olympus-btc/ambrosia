"use client";

import { useEffect, useState } from "react";

import { addToast, Button, Card, CardBody, CardHeader, Select, SelectItem, Switch } from "@heroui/react";
import { useTranslations } from "next-intl";

import { usePermission } from "@/hooks/usePermission";
import formatDate from "@/lib/formatDate";
import { getBackupAutomationStatus, updateBackupAutomationSettings } from "@/services/backupAutomationService";
import { downloadMostRecentAutomaticBackup } from "@/services/backupService";
import WalletGuard from "@components/auth/WalletGuard";

const CONFIGURABLE_BACKUP_CADENCE_DAYS = [1, 3, 7, 14, 30];
const CADENCE_OPTION_TRANSLATION_KEYS = {
  1: "cadenceOptionDaily",
  3: "cadenceOptionEvery3Days",
  7: "cadenceOptionWeekly",
  14: "cadenceOptionEvery2Weeks",
  30: "cadenceOptionMonthly",
};

export function BackupAutomationCard() {
  const settingsTranslations = useTranslations("settings");
  const canUpdateSettings = usePermission({ allOf: ["settings_update"] });
  const [backupAutomationStatus, setBackupAutomationStatus] = useState(null);
  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftCadenceDays, setDraftCadenceDays] = useState(CONFIGURABLE_BACKUP_CADENCE_DAYS[0]);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [guardAction, setGuardAction] = useState(null);
  const [isDownloadingLatestBackup, setIsDownloadingLatestBackup] = useState(false);

  useEffect(() => {
    let isMounted = true;
    getBackupAutomationStatus()
      .then((loadedBackupAutomationStatus) => {
        if (!isMounted) return;
        setBackupAutomationStatus(loadedBackupAutomationStatus);
        setDraftEnabled(loadedBackupAutomationStatus.enabled);
        setDraftCadenceDays(loadedBackupAutomationStatus.cadenceDays);
      })
      .catch((loadBackupAutomationStatusError) => {
        console.error("Failed to load backup automation settings:", loadBackupAutomationStatusError);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const isLoadingBackupAutomationStatus = backupAutomationStatus == null;
  const areBackupAutomationSettingsDisabled = !canUpdateSettings || isLoadingBackupAutomationStatus || isSavingSettings;
  const hasUnsavedSettingsChanges =
    !isLoadingBackupAutomationStatus &&
    (draftEnabled !== backupAutomationStatus.enabled || draftCadenceDays !== backupAutomationStatus.cadenceDays);

  const saveSettings = async (rolePassword) => {
    setIsSavingSettings(true);
    try {
      const updatedBackupAutomationStatus = await updateBackupAutomationSettings({
        enabled: draftEnabled,
        cadenceDays: draftCadenceDays,
        rolePassword,
      });
      setBackupAutomationStatus(updatedBackupAutomationStatus);
      addToast({
        title: settingsTranslations("cardBackupAutomation.successTitle"),
        description: settingsTranslations("cardBackupAutomation.successDescription"),
        color: "success",
      });
    } catch (updateBackupAutomationSettingsError) {
      console.error("Failed to update backup automation settings:", updateBackupAutomationSettingsError);
      addToast({
        title: settingsTranslations("cardBackupAutomation.errorTitle"),
        description: settingsTranslations("cardBackupAutomation.errorDescription"),
        color: "danger",
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const downloadLatestBackup = async (rolePassword) => {
    setIsDownloadingLatestBackup(true);
    try {
      await downloadMostRecentAutomaticBackup(rolePassword);
      addToast({
        title: settingsTranslations("cardBackupAutomation.downloadSuccessTitle"),
        description: settingsTranslations("cardBackupAutomation.downloadSuccessDescription"),
        color: "success",
      });
    } catch (downloadMostRecentAutomaticBackupError) {
      console.error("Failed to download the most recent automatic backup:", downloadMostRecentAutomaticBackupError);
      addToast({
        title: settingsTranslations("cardBackupAutomation.errorTitle"),
        description: settingsTranslations("cardBackupAutomation.downloadErrorDescription"),
        color: "danger",
      });
    } finally {
      setIsDownloadingLatestBackup(false);
    }
  };

  const handleGuardAuthorized = async (rolePassword) => {
    const authorizedGuardAction = guardAction;
    setGuardAction(null);
    if (authorizedGuardAction === "save") {
      await saveSettings(rolePassword);
    } else if (authorizedGuardAction === "download") {
      await downloadLatestBackup(rolePassword);
    }
  };

  const handleGuardCancelled = () => {
    if (guardAction === "save") {
      setDraftEnabled(backupAutomationStatus.enabled);
      setDraftCadenceDays(backupAutomationStatus.cadenceDays);
    }
    setGuardAction(null);
  };

  return (
    <Card shadow="none" className="rounded-lg mb-6 p-6 shadow-lg">
      <CardHeader className="flex flex-col items-start pb-0">
        <h2 className="text-lg sm:text-xl xl:text-2xl font-semibold text-green-900">
          {settingsTranslations("cardBackupAutomation.title")}
        </h2>
      </CardHeader>

      <CardBody className="gap-4">
        <p className="text-sm text-gray-500">{settingsTranslations("cardBackupAutomation.description")}</p>

        <div className="flex flex-col gap-1">
          <Switch isSelected={draftEnabled} onValueChange={setDraftEnabled} isDisabled={areBackupAutomationSettingsDisabled}>
            <span className="text-sm font-medium">{settingsTranslations("cardBackupAutomation.enableLabel")}</span>
          </Switch>
          <p className="text-xs text-gray-500">{settingsTranslations("cardBackupAutomation.enableDescription")}</p>
        </div>

        <Select
          className="max-w-xs"
          label={settingsTranslations("cardBackupAutomation.cadenceLabel")}
          selectedKeys={[String(draftCadenceDays)]}
          onChange={(cadenceChangeEvent) => {
            if (cadenceChangeEvent.target.value) setDraftCadenceDays(Number(cadenceChangeEvent.target.value));
          }}
          isDisabled={areBackupAutomationSettingsDisabled || !draftEnabled}
          disallowEmptySelection
        >
          {CONFIGURABLE_BACKUP_CADENCE_DAYS.map((configurableCadenceDays) => (
            <SelectItem key={String(configurableCadenceDays)}>
              {settingsTranslations(`cardBackupAutomation.${CADENCE_OPTION_TRANSLATION_KEYS[configurableCadenceDays]}`)}
            </SelectItem>
          ))}
        </Select>

        {!isLoadingBackupAutomationStatus && (
          <div className="flex flex-col items-start gap-1 text-sm text-gray-500">
            <span>
              {settingsTranslations("cardBackupAutomation.lastSuccessfulBackupLabel")}:{" "}
              {formatDate(backupAutomationStatus.lastSuccessfulBackupAt)}
            </span>
            {backupAutomationStatus.lastFailureReason && (
              <span className="text-danger">
                {settingsTranslations("cardBackupAutomation.lastFailureLabel")}: {backupAutomationStatus.lastFailureReason}
              </span>
            )}
            {backupAutomationStatus.lastSuccessfulBackupAt && (
              <Button
                color="primary"
                className="bg-green-800 h-8 min-w-16 px-3 rounded-small sm:h-10 sm:min-w-20 sm:px-4 sm:rounded-medium"
                isLoading={isDownloadingLatestBackup}
                isDisabled={isDownloadingLatestBackup}
                onPress={() => setGuardAction("download")}
              >
                {settingsTranslations("cardBackupAutomation.downloadLatestButton")}
              </Button>
            )}
          </div>
        )}

        <p className="text-sm text-gray-500">{settingsTranslations("cardBackupAutomation.localOnlyHint")}</p>

        {canUpdateSettings && (
          <div className="flex justify-start">
            <Button
              color="primary"
              className="bg-green-800 h-8 min-w-16 px-3 rounded-small sm:h-10 sm:min-w-20 sm:px-4 sm:rounded-medium"
              isLoading={isSavingSettings}
              isDisabled={!hasUnsavedSettingsChanges || isLoadingBackupAutomationStatus || isSavingSettings}
              onPress={() => setGuardAction("save")}
            >
              {settingsTranslations("cardBackupAutomation.saveButton")}
            </Button>
          </div>
        )}
      </CardBody>

      {guardAction && (
        <WalletGuard
          onAuthorized={handleGuardAuthorized}
          onCancel={handleGuardCancelled}
          title={settingsTranslations("cardBackupAutomation.walletGuardTitle")}
          passwordLabel={settingsTranslations("cardBackupAutomation.walletGuardPasswordLabel")}
          confirmText={settingsTranslations("cardBackupAutomation.walletGuardConfirmButton")}
          cancelText={settingsTranslations("cardBackupAutomation.walletGuardCancelButton")}
        />
      )}
    </Card>
  );
}
