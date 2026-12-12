"use client";

import { Input } from "@heroui/react";
import { useTranslations } from "next-intl";

import { buildRequiredFieldErrorMessage } from "@/lib/requiredFieldErrorMessage";

export function PayoutAccountTextField({ fieldName, payoutAccountForm, onFieldChange, isRequired = false, description }) {
  const payoutAccountsTranslations = useTranslations("freelancerSettings.payoutAccounts");

  return (
    <Input
      label={payoutAccountsTranslations(`fields.${fieldName}`)}
      type="text"
      placeholder={payoutAccountsTranslations(`placeholders.${fieldName}`)}
      isRequired={isRequired}
      errorMessage={isRequired ? buildRequiredFieldErrorMessage(payoutAccountsTranslations(`requiredErrors.${fieldName}`)) : undefined}
      description={description}
      value={payoutAccountForm[fieldName]}
      onChange={(changeEvent) => onFieldChange(fieldName, changeEvent.target.value)}
    />
  );
}
