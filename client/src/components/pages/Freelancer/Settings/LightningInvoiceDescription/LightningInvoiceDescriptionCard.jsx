"use client";

import { useEffect, useState } from "react";

import { addToast, Button, Card, CardBody, CardHeader, Select, SelectItem } from "@heroui/react";
import { useTranslations } from "next-intl";

import { usePermission } from "@/hooks/usePermission";
import { useConfigurations } from "@/providers/configurations/configurationsProvider";
import { DATE_FORMATS } from "@components/pages/Store/Settings/TicketTemplates/defaults";

import {
  DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_DATE_FORMAT,
  DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE,
  getConfiguredLightningInvoiceDescription,
  LightningInvoiceDescriptionEditor,
} from "../../LightningInvoiceDescription";

export function LightningInvoiceDescriptionCard() {
  const freelancerSettingsTranslations = useTranslations("freelancerSettings");
  const canUpdateSettings = usePermission({ allOf: ["settings_update"] });
  const { config: businessConfig, updateConfig, isLoading } = useConfigurations();
  const {
    descriptionTemplate: configuredDescriptionTemplate,
    dateFormat: configuredDateFormat,
  } = getConfiguredLightningInvoiceDescription(businessConfig);
  const [draftDescriptionTemplate, setDraftDescriptionTemplate] = useState(configuredDescriptionTemplate);
  const [draftDateFormat, setDraftDateFormat] = useState(configuredDateFormat);
  const [isSavingDescription, setIsSavingDescription] = useState(false);

  useEffect(() => {
    setDraftDescriptionTemplate(configuredDescriptionTemplate);
    setDraftDateFormat(configuredDateFormat);
  }, [configuredDescriptionTemplate, configuredDateFormat]);

  const trimmedDescriptionTemplate = draftDescriptionTemplate.trim();
  const hasUnsavedDescriptionChanges =
    trimmedDescriptionTemplate !== configuredDescriptionTemplate || draftDateFormat !== configuredDateFormat;
  const isDefaultDescription =
    draftDescriptionTemplate === DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE &&
    draftDateFormat === DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_DATE_FORMAT;
  const isEditingDisabled = !canUpdateSettings || isLoading || isSavingDescription;

  const handleRestoreDefault = () => {
    setDraftDescriptionTemplate(DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE);
    setDraftDateFormat(DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_DATE_FORMAT);
  };

  const handleSave = async () => {
    if (!hasUnsavedDescriptionChanges || !trimmedDescriptionTemplate) return;
    setIsSavingDescription(true);
    try {
      await updateConfig({
        ...(businessConfig || {}),
        lightningInvoiceDescriptionTemplate: trimmedDescriptionTemplate,
        lightningInvoiceDescriptionDateFormat: draftDateFormat,
      });
      setDraftDescriptionTemplate(trimmedDescriptionTemplate);
      addToast({
        title: freelancerSettingsTranslations("cardLightningInvoiceDescription.successTitle"),
        description: freelancerSettingsTranslations("cardLightningInvoiceDescription.successDescription"),
        color: "success",
      });
    } catch (updateConfigError) {
      console.error("Failed to update the lightning invoice description:", updateConfigError);
      addToast({
        title: freelancerSettingsTranslations("cardLightningInvoiceDescription.errorTitle"),
        description: freelancerSettingsTranslations("cardLightningInvoiceDescription.errorDescription"),
        color: "danger",
      });
    } finally {
      setIsSavingDescription(false);
    }
  };

  return (
    <Card shadow="none" className="rounded-lg mb-6 p-6 shadow-lg">
      <CardHeader className="flex flex-col items-start pb-0">
        <h2 className="text-lg sm:text-xl xl:text-2xl font-semibold text-green-900">
          {freelancerSettingsTranslations("cardLightningInvoiceDescription.title")}
        </h2>
      </CardHeader>

      <CardBody className="gap-4">
        <p className="text-sm text-gray-500">{freelancerSettingsTranslations("cardLightningInvoiceDescription.description")}</p>

        <Select
          className="max-w-xs"
          label={freelancerSettingsTranslations("cardLightningInvoiceDescription.dateFormatLabel")}
          selectedKeys={[draftDateFormat]}
          onChange={(dateFormatChangeEvent) => {
            if (dateFormatChangeEvent.target.value) setDraftDateFormat(dateFormatChangeEvent.target.value);
          }}
          isDisabled={isEditingDisabled}
        >
          {DATE_FORMATS.map((dateFormat) => (
            <SelectItem key={dateFormat} value={dateFormat}>
              {freelancerSettingsTranslations(`cardLightningInvoiceDescription.dateFormats.${dateFormat}`)}
            </SelectItem>
          ))}
        </Select>

        <LightningInvoiceDescriptionEditor
          label={freelancerSettingsTranslations("cardLightningInvoiceDescription.label")}
          descriptionTemplate={draftDescriptionTemplate}
          dateFormat={draftDateFormat}
          businessName={businessConfig?.businessName}
          isDisabled={isEditingDisabled}
          onDescriptionTemplateChange={setDraftDescriptionTemplate}
        />

        {canUpdateSettings && (
          <div className="flex justify-end gap-2">
            <Button
              variant="bordered"
              size="sm"
              isDisabled={isDefaultDescription || isEditingDisabled}
              onPress={handleRestoreDefault}
            >
              {freelancerSettingsTranslations("cardLightningInvoiceDescription.restoreButton")}
            </Button>
            <Button
              color="primary"
              size="sm"
              isLoading={isSavingDescription}
              isDisabled={!hasUnsavedDescriptionChanges || !trimmedDescriptionTemplate || isEditingDisabled}
              onPress={handleSave}
            >
              {freelancerSettingsTranslations("cardLightningInvoiceDescription.saveButton")}
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
