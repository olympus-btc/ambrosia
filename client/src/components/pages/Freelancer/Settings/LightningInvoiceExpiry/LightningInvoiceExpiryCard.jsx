"use client";

import { useEffect, useState } from "react";

import { addToast, Button, Card, CardBody, CardHeader, Select, SelectItem } from "@heroui/react";
import { useTranslations } from "next-intl";

import { usePermission } from "@/hooks/usePermission";
import { useConfigurations } from "@/providers/configurations/configurationsProvider";

import {
  formatLightningInvoiceExpiryDays,
  getConfiguredLightningInvoiceExpiryDays,
  isLongLightningInvoiceExpiry,
  LIGHTNING_INVOICE_EXPIRY_DAYS_OPTIONS,
} from "../../Invoices/lightningInvoiceExpiry";

export function LightningInvoiceExpiryCard() {
  const freelancerSettingsTranslations = useTranslations("freelancerSettings");
  const expiryDayUnits = {
    singleDayUnit: freelancerSettingsTranslations("cardLightningInvoiceExpiry.singleDayUnit"),
    multipleDaysUnit: freelancerSettingsTranslations("cardLightningInvoiceExpiry.multipleDaysUnit"),
  };
  const canUpdateSettings = usePermission({ allOf: ["settings_update"] });
  const { config: businessConfig, updateConfig, isLoading } = useConfigurations();
  const configuredExpiryDays = getConfiguredLightningInvoiceExpiryDays(businessConfig);
  const [draftExpiryDays, setDraftExpiryDays] = useState(configuredExpiryDays);
  const [isSavingExpiryDays, setIsSavingExpiryDays] = useState(false);

  useEffect(() => {
    setDraftExpiryDays(configuredExpiryDays);
  }, [configuredExpiryDays]);

  const hasUnsavedExpiryDaysChanges = draftExpiryDays !== configuredExpiryDays;

  const handleSave = async () => {
    if (!hasUnsavedExpiryDaysChanges) return;
    setIsSavingExpiryDays(true);
    try {
      await updateConfig({ ...(businessConfig || {}), lightningInvoiceExpiryDays: draftExpiryDays });
      addToast({
        title: freelancerSettingsTranslations("cardLightningInvoiceExpiry.successTitle"),
        description: freelancerSettingsTranslations("cardLightningInvoiceExpiry.successDescription"),
        color: "success",
      });
    } catch (updateConfigError) {
      console.error("Failed to update the lightning invoice expiry:", updateConfigError);
      addToast({
        title: freelancerSettingsTranslations("cardLightningInvoiceExpiry.errorTitle"),
        description: freelancerSettingsTranslations("cardLightningInvoiceExpiry.errorDescription"),
        color: "danger",
      });
    } finally {
      setIsSavingExpiryDays(false);
    }
  };

  return (
    <Card shadow="none" className="rounded-lg mb-6 p-6 shadow-lg">
      <CardHeader className="flex flex-col items-start pb-0">
        <h2 className="text-lg sm:text-xl xl:text-2xl font-semibold text-green-900">
          {freelancerSettingsTranslations("cardLightningInvoiceExpiry.title")}
        </h2>
      </CardHeader>

      <CardBody className="gap-4">
        <p className="text-sm text-gray-500">{freelancerSettingsTranslations("cardLightningInvoiceExpiry.description")}</p>

        <Select
          className="max-w-xs"
          label={freelancerSettingsTranslations("cardLightningInvoiceExpiry.label")}
          selectedKeys={[String(draftExpiryDays)]}
          description={
            isLongLightningInvoiceExpiry(draftExpiryDays)
              ? freelancerSettingsTranslations("cardLightningInvoiceExpiry.longExpiryWarning")
              : undefined
          }
          classNames={{ description: "text-warning-600" }}
          onChange={(expiryDaysChangeEvent) => {
            if (expiryDaysChangeEvent.target.value) setDraftExpiryDays(Number(expiryDaysChangeEvent.target.value));
          }}
          isDisabled={!canUpdateSettings || isLoading || isSavingExpiryDays}
        >
          {LIGHTNING_INVOICE_EXPIRY_DAYS_OPTIONS.map((expiryDaysOption) => (
            <SelectItem key={expiryDaysOption} value={expiryDaysOption}>
              {formatLightningInvoiceExpiryDays(expiryDaysOption, expiryDayUnits)}
            </SelectItem>
          ))}
        </Select>

        {canUpdateSettings && (
          <div className="flex justify-end">
            <Button
              color="primary"
              size="sm"
              isLoading={isSavingExpiryDays}
              isDisabled={!hasUnsavedExpiryDaysChanges || isLoading || isSavingExpiryDays}
              onPress={handleSave}
            >
              {freelancerSettingsTranslations("cardLightningInvoiceExpiry.saveButton")}
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
