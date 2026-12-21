import { DEFAULT_PRINT_FORMATS } from "@components/pages/Store/Settings/TicketTemplates/defaults";
import { formatPrintDate } from "@components/pages/Store/Settings/TicketTemplates/TicketElements/formatPrintDateTime";

export const DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE =
  "{{config.businessName}} {{invoice.number}} ({{invoice.periodStart}} - {{invoice.periodEnd}})";
export const DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_DATE_FORMAT = DEFAULT_PRINT_FORMATS.dateFormat;
export const MAX_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE_LENGTH = 500;
export const MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH = 128;

export const LIGHTNING_INVOICE_DESCRIPTION_VARIABLE_GROUPS = [
  {
    group: "config",
    variables: [{ key: "{{config.businessName}}", label: "businessName" }],
  },
  {
    group: "client",
    variables: [{ key: "{{client.name}}", label: "clientName" }],
  },
  {
    group: "invoice",
    variables: [
      { key: "{{invoice.number}}", label: "invoiceNumber" },
      { key: "{{invoice.periodStart}}", label: "periodStart" },
      { key: "{{invoice.periodEnd}}", label: "periodEnd" },
      { key: "{{invoice.total}}", label: "total" },
    ],
  },
];

const ELLIPSIS = "…";
const VARIABLE_PATTERN = /\{\{[A-Za-z.]+\}\}/g;
const TRAILING_HIGH_SURROGATE_PATTERN = /[\uD800-\uDBFF]$/;

const SAMPLE_DESCRIPTION_DATA = {
  businessName: "Alice Studio",
  clientName: "Acme",
  invoiceNumber: "2026-000012",
  periodStart: new Date(2026, 11, 7),
  periodEnd: new Date(2026, 11, 11),
  totalAmount: "1500.00",
  currencyAcronym: "USD",
};

export function getConfiguredLightningInvoiceDescription(businessConfig) {
  return {
    descriptionTemplate: businessConfig?.lightningInvoiceDescriptionTemplate || DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE,
    dateFormat: businessConfig?.lightningInvoiceDescriptionDateFormat || DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_DATE_FORMAT,
  };
}

function resolveVariables(descriptionTemplate, variableValues) {
  return descriptionTemplate
    .replace(VARIABLE_PATTERN, (variable) => variableValues[variable] ?? variable)
    .replace(/\s+/g, " ")
    .trim();
}

function truncateDescription(description) {
  if (description.length <= MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH) return description;
  const truncatedDescription = description
    .slice(0, MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH - ELLIPSIS.length)
    .replace(TRAILING_HIGH_SURROGATE_PATTERN, "")
    .trimEnd();
  return `${truncatedDescription}${ELLIPSIS}`;
}

export function previewLightningInvoiceDescription({
  descriptionTemplate,
  dateFormat,
  businessName,
  clientName,
  currencyAcronym,
}) {
  const variableValues = {
    "{{config.businessName}}": businessName || SAMPLE_DESCRIPTION_DATA.businessName,
    "{{client.name}}": clientName?.trim() || SAMPLE_DESCRIPTION_DATA.clientName,
    "{{invoice.number}}": SAMPLE_DESCRIPTION_DATA.invoiceNumber,
    "{{invoice.periodStart}}": formatPrintDate(SAMPLE_DESCRIPTION_DATA.periodStart, dateFormat),
    "{{invoice.periodEnd}}": formatPrintDate(SAMPLE_DESCRIPTION_DATA.periodEnd, dateFormat),
    "{{invoice.total}}": `${SAMPLE_DESCRIPTION_DATA.totalAmount} ${currencyAcronym || SAMPLE_DESCRIPTION_DATA.currencyAcronym}`,
  };
  const fullDescription = resolveVariables(descriptionTemplate, variableValues);

  return {
    description: truncateDescription(fullDescription),
    fullLength: fullDescription.length,
    isTruncated: fullDescription.length > MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH,
  };
}
