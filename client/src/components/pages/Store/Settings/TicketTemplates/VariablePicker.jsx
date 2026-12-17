"use client";

import { VariablePicker } from "@components/shared/TemplateVariables";

const VARIABLE_GROUPS = [
  {
    group: "config",
    variables: [
      { key: "{{config.businessName}}", label: "businessName" },
      { key: "{{config.businessAddress}}", label: "businessAddress" },
      { key: "{{config.businessPhone}}", label: "businessPhone" },
      { key: "{{config.businessEmail}}", label: "businessEmail" },
    ],
  },
  {
    group: "print",
    variables: [
      { key: "{{print.date}}", label: "printDate" },
      { key: "{{print.time}}", label: "printTime" },
      { key: "{{print.dateTime}}", label: "printDateTime" },
    ],
  },
  {
    group: "shift",
    ticketType: "SHIFT_CLOSE",
    variables: [
      { key: "{{shift.cashier}}", label: "cashier" },
      { key: "{{shift.openedAt}}", label: "openedAt" },
      { key: "{{shift.closedAt}}", label: "closedAt" },
      { key: "{{shift.totalTickets}}", label: "totalTickets" },
      { key: "{{shift.totalSales}}", label: "totalSales" },
      { key: "{{shift.totalTips}}", label: "totalTips" },
      { key: "{{shift.initialAmount}}", label: "initialAmount" },
      { key: "{{shift.cashSales}}", label: "cashSales" },
      { key: "{{shift.cashRefunds}}", label: "cashRefunds" },
      { key: "{{shift.expectedCash}}", label: "expectedCash" },
      { key: "{{shift.countedCash}}", label: "countedCash" },
      { key: "{{shift.difference}}", label: "difference" },
    ],
  },
];

export function TemplateVariablePicker({ templateText = "", ticketType, onSelect, onDeselect, settingsTranslations }) {
  const availableVariableGroups = VARIABLE_GROUPS
    .filter((variableGroup) => !variableGroup.ticketType || variableGroup.ticketType === ticketType)
    .map(({ group, variables }) => ({
      group,
      groupLabel: settingsTranslations(`templates.variables.groups.${group}`),
      variables: variables.map(({ key, label }) => ({
        key,
        variableLabel: settingsTranslations(`templates.variables.${label}`),
      })),
    }));

  return (
    <VariablePicker
      title={settingsTranslations("templates.variables.title")}
      tooltip={settingsTranslations("templates.variables.tooltip")}
      variableGroups={availableVariableGroups}
      templateText={templateText}
      onSelect={onSelect}
      onDeselect={onDeselect}
    />
  );
}
