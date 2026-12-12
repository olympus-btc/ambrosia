import {
  DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE,
  getConfiguredLightningInvoiceDescription,
  MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH,
  previewLightningInvoiceDescription,
} from "../lightningInvoiceDescription";

function previewDescription(descriptionTemplate, overrides = {}) {
  return previewLightningInvoiceDescription({
    descriptionTemplate,
    dateFormat: "DAY_MONTH_YEAR",
    businessName: "Alice Freelance",
    clientName: "Acme",
    currencyAcronym: "EUR",
    ...overrides,
  });
}

describe("getConfiguredLightningInvoiceDescription", () => {
  it("falls back to the default template and date format", () => {
    expect(getConfiguredLightningInvoiceDescription(null)).toEqual({
      descriptionTemplate: DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE,
      dateFormat: "DAY_MONTH_YEAR",
    });
  });

  it("returns the saved template and date format", () => {
    expect(getConfiguredLightningInvoiceDescription({
      lightningInvoiceDescriptionTemplate: "{{client.name}}",
      lightningInvoiceDescriptionDateFormat: "YEAR_MONTH_DAY",
    })).toEqual({ descriptionTemplate: "{{client.name}}", dateFormat: "YEAR_MONTH_DAY" });
  });
});

describe("previewLightningInvoiceDescription", () => {
  it("resolves the default template", () => {
    expect(previewDescription(DEFAULT_LIGHTNING_INVOICE_DESCRIPTION_TEMPLATE).description)
      .toBe("Alice Freelance 2026-000012 (07/12/2026 - 11/12/2026)");
  });

  it("uses the selected date format", () => {
    expect(previewDescription("{{invoice.periodStart}}", { dateFormat: "YEAR_MONTH_DAY" }).description).toBe("2026-12-07");
  });

  it("resolves the client name and the total in the client currency", () => {
    expect(previewDescription("{{client.name}}: {{invoice.total}}").description).toBe("Acme: 1500.00 EUR");
  });

  it("does not expand variables contained in the replaced values", () => {
    expect(previewDescription("{{client.name}}", { clientName: "{{invoice.total}}" }).description).toBe("{{invoice.total}}");
  });

  it("keeps unknown variables as literal text", () => {
    expect(previewDescription("{{invoice.unknown}}").description).toBe("{{invoice.unknown}}");
  });

  it("shortens descriptions over the maximum length", () => {
    const { description, fullLength, isTruncated } = previewDescription("a".repeat(200));

    expect(description).toHaveLength(MAX_LIGHTNING_INVOICE_DESCRIPTION_LENGTH);
    expect(description.endsWith("…")).toBe(true);
    expect(fullLength).toBe(200);
    expect(isTruncated).toBe(true);
  });

  it("does not split an emoji when shortening", () => {
    expect(previewDescription(`${"a".repeat(126)}😀😀`).description).toBe(`${"a".repeat(126)}…`);
  });
});
