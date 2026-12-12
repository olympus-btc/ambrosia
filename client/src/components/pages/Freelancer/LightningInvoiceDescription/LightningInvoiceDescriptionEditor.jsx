"use client";

import { Input, Tooltip } from "@heroui/react";
import { useTranslations } from "next-intl";

import { useTemplateVariableInsertion, VariablePicker } from "@components/shared/TemplateVariables";

import {
  LIGHTNING_INVOICE_DESCRIPTION_VARIABLE_GROUPS,
  MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH,
  MAX_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE_LENGTH,
  previewLightningInvoiceDescription,
} from "./lightningInvoiceDescription";

export function LightningInvoiceDescriptionEditor({
  label,
  helpText,
  descriptionTemplate,
  fallbackDescriptionTemplate = "",
  dateFormat,
  businessName,
  clientName,
  currencyAcronym,
  isDisabled = false,
  onDescriptionTemplateChange,
}) {
  const descriptionTranslations = useTranslations("freelanceLightningInvoiceDescription");

  const handleDescriptionTemplateChange = (updatedDescriptionTemplate) => {
    if (updatedDescriptionTemplate.length > MAX_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE_LENGTH) return;
    onDescriptionTemplateChange(updatedDescriptionTemplate);
  };

  const { rememberCursorRange, selectVariable, deselectVariable } = useTemplateVariableInsertion(
    descriptionTemplate,
    handleDescriptionTemplateChange,
  );

  const variableGroups = LIGHTNING_INVOICE_DESCRIPTION_VARIABLE_GROUPS.map(({ group, variables }) => ({
    group,
    groupLabel: descriptionTranslations(`variables.groups.${group}`),
    variables: variables.map(({ key, label: variableName }) => ({
      key,
      variableLabel: descriptionTranslations(`variables.${variableName}`),
    })),
  }));

  const { description, fullLength, isTruncated } = previewLightningInvoiceDescription({
    descriptionTemplate: descriptionTemplate.trim() || fallbackDescriptionTemplate,
    dateFormat,
    businessName,
    clientName,
    currencyAcronym,
  });

  return (
    <div className="flex flex-col gap-3">
      <Input
        label={label}
        description={helpText}
        placeholder={fallbackDescriptionTemplate || undefined}
        value={descriptionTemplate}
        isDisabled={isDisabled}
        onChange={(templateChangeEvent) => handleDescriptionTemplateChange(templateChangeEvent.target.value)}
        onSelect={rememberCursorRange}
        endContent={(
          <Tooltip
            showArrow
            placement="right"
            size="sm"
            content={descriptionTranslations("variables.tooltip")}
            classNames={{ base: "before:rounded-none before:shadow-none shadow-none", content: "rounded-md border-none shadow-none" }}
          >
            <div>
              <VariablePicker
                title={descriptionTranslations("variables.title")}
                variableGroups={variableGroups}
                templateText={descriptionTemplate}
                isDisabled={isDisabled}
                onSelect={selectVariable}
                onDeselect={deselectVariable}
              />
            </div>
          </Tooltip>
        )}
      />

      <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
          <span>{descriptionTranslations("previewTitle")}</span>
          <span className={isTruncated ? "text-warning-600" : ""}>
            {`${fullLength}/${MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH}`}
          </span>
        </div>
        <p className="mt-1 text-sm text-gray-900 wrap-anywhere">
          {description || descriptionTranslations("previewEmpty")}
        </p>
        {isTruncated && (
          <p className="mt-1 text-xs text-warning-600">{descriptionTranslations("truncatedWarning")}</p>
        )}
      </div>
    </div>
  );
}
