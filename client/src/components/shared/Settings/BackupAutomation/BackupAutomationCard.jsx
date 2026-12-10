"use client";

import { useEffect, useState } from "react";

import { addToast, Button, Card, CardBody, CardHeader, Select, SelectItem, Switch } from "@heroui/react";
import { useTranslations } from "next-intl";

import { usePermission } from "@/hooks/usePermission";
import formatDate from "@/lib/formatDate";
import { getBackupAutomationStatus, updateBackupAutomationSettings } from "@/services/backupAutomationService";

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

  const handleSave = async () => {
    if (!hasUnsavedSettingsChanges) return;
    setIsSavingSettings(true);
    try {
      const updatedBackupAutomationStatus = await updateBackupAutomationSettings({
        enabled: draftEnabled,
        cadenceDays: draftCadenceDays,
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
          <Switch
            isSelected={draftEnabled}
            onValueChange={setDraftEnabled}
            isDisabled={areBackupAutomationSettingsDisabled}
            size="sm"
          >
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
          <div className="flex flex-col gap-1 text-xs text-gray-500">
            <span>
              {settingsTranslations("cardBackupAutomation.lastSuccessfulBackupLabel")}:{" "}
              {formatDate(backupAutomationStatus.lastSuccessfulBackupAt)}
            </span>
            {backupAutomationStatus.lastFailureReason && (
              <span className="text-danger">
                {settingsTranslations("cardBackupAutomation.lastFailureLabel")}: {backupAutomationStatus.lastFailureReason}
              </span>
            )}
          </div>
        )}

        <p className="text-xs text-gray-500">{settingsTranslations("cardBackupAutomation.localOnlyHint")}</p>

        {canUpdateSettings && (
          <div className="flex justify-end">
            <Button
              color="primary"
              size="sm"
              isLoading={isSavingSettings}
              isDisabled={!hasUnsavedSettingsChanges || isLoadingBackupAutomationStatus || isSavingSettings}
              onPress={handleSave}
            >
              {settingsTranslations("cardBackupAutomation.saveButton")}
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
