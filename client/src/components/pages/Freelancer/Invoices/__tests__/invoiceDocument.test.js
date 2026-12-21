import { buildFreelanceInvoiceHtmlDocument } from "../invoiceDocument";

const documentTranslations = {
  invoiceTitle: "Invoice",
  businessFallbackName: "Business",
  client: "Client",
  period: "Period",
  status: "Status",
  statusLabel: "Draft",
  lineItems: "Line items",
  lineItem: "Line item",
  duration: "Duration",
  rate: "Rate",
  amount: "Amount",
  total: "Total",
  noLineItems: "No line items",
  bankDetails: "Bank transfer details",
  lightningDetails: "Lightning invoice",
  lightningValidUntil: "Valid until",
  lightningCopyHint: "Triple-click the box to copy",
  accountHolder: "Account holder",
  bankName: "Bank",
  accountNumber: "Account number",
  clabe: "CLABE",
  swift: "SWIFT",
  iban: "IBAN",
};

const businessConfig = {
  businessName: "Freelance Studio",
  businessAddress: "123 Main St",
  businessPhone: "5551234567",
  businessEmail: "hello@example.com",
  businessTaxId: "ABC123",
  businessLogoUrl: "https://example.com/logo.png",
};

const lineItem = {
  id: "line-1",
  projectName: "Website",
  taskName: "Development",
  quantityMinutes: 90,
  rateCents: 10000,
  amountCents: 15000,
};

const canvasContext = { scale: jest.fn(), fillText: jest.fn() };

describe("buildFreelanceInvoiceHtmlDocument", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext);
    jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,invoice");
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders issuer, invoice summary, line items, and bank payout instructions", () => {
    const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({
      businessConfig,
      documentTranslations,
      invoice: {
        invoiceNumber: "2026-0001",
        clientName: "Acme",
        periodStart: "2026-10-01",
        periodEnd: "2026-10-31",
        currencyAcronym: "USD",
        status: "draft",
        totalCents: 15000,
        paymentMethod: "bank",
        payoutSnapshot: JSON.stringify({
          accountHolder: "Freelance Studio",
          bankName: "Bank A",
          accountNumber: "123456",
          clabe: "012345678901234567",
        }),
        lineItems: [lineItem],
      },
    });

    expect(invoiceHtmlDocument).toContain("Freelance Studio");
    expect(invoiceHtmlDocument).toContain("2026-0001");
    expect(invoiceHtmlDocument).toContain("Acme");
    expect(invoiceHtmlDocument).toContain("Website");
    expect(invoiceHtmlDocument).toContain("Development");
    expect(invoiceHtmlDocument).toContain("USD 150.00");
    expect(invoiceHtmlDocument).toContain("Bank transfer details");
    expect(invoiceHtmlDocument).toContain("012345678901234567");
    expect(invoiceHtmlDocument).toContain("border-collapse:collapse;margin-top:10px;width:100%;");
    expect(invoiceHtmlDocument).toContain("text-align:right;vertical-align:top;");
    expect(invoiceHtmlDocument).not.toContain("Draft");
  });

  it("renders Lightning payment instructions", () => {
    const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({
      businessConfig,
      documentTranslations,
      invoice: {
        invoiceNumber: "2026-0002",
        clientName: "Acme",
        currencyAcronym: "USD",
        totalCents: 1000,
        paymentMethod: "lightning",
        bolt11: "lnbc1invoice",
        lineItems: [],
      },
    });

    expect(invoiceHtmlDocument).toContain("Lightning invoice");
    expect(new DOMParser().parseFromString(invoiceHtmlDocument, "text/html").body.textContent).toContain("lnbc1invoice");
    expect(invoiceHtmlDocument).toContain("No line items");
    expect(invoiceHtmlDocument).toContain('aria-label="Lightning invoice QR code"');
    expect(invoiceHtmlDocument).toContain("viewBox=");
  });

  it("shows the Lightning invoice as an image covered by a single line of selectable text", () => {
    const longLightningInvoice = `lnbc1${"q".repeat(395)}`;
    const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({
      businessConfig,
      documentTranslations,
      invoice: {
        invoiceNumber: "2026-0005",
        paymentMethod: "lightning",
        bolt11: longLightningInvoice,
        lineItems: [],
      },
    });
    const parsedInvoiceDocument = new DOMParser().parseFromString(invoiceHtmlDocument, "text/html");
    const selectableTexts = [...parsedInvoiceDocument.querySelectorAll("svg text")];
    const drawnInvoice = canvasContext.fillText.mock.calls.map(([character]) => character).join("");

    expect(selectableTexts).toHaveLength(1);
    expect(selectableTexts[0].textContent).toBe(longLightningInvoice);
    expect(parsedInvoiceDocument.querySelector("svg image").getAttribute("href")).toBe("data:image/png;base64,invoice");
    expect(drawnInvoice).toBe(longLightningInvoice);
    expect(parsedInvoiceDocument.body.textContent.split(longLightningInvoice)).toHaveLength(2);
    expect(invoiceHtmlDocument).toContain("Triple-click the box to copy");
  });

  it("spans the selectable Lightning invoice across the visible text with wide first and last characters so selection handles at the box edges cover every character", () => {
    const lightningInvoice = `lnbc1${"q".repeat(340)}x7h`;
    const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({
      businessConfig,
      documentTranslations,
      invoice: {
        invoiceNumber: "2026-0006",
        paymentMethod: "lightning",
        bolt11: lightningInvoice,
        lineItems: [],
      },
    });
    const parsedInvoiceDocument = new DOMParser().parseFromString(invoiceHtmlDocument, "text/html");
    const visibleInvoiceImage = parsedInvoiceDocument.querySelector("svg image");
    const selectableText = parsedInvoiceDocument.querySelector("svg text");
    const selectableTextSpans = [...selectableText.children];
    const [firstCharacterSpan, middleCharactersSpan, lastCharacterSpan] = selectableTextSpans;
    const textLengthOf = (selectableTextSpan) => Number(selectableTextSpan.getAttribute("textLength"));
    const middleCharacterWidth = textLengthOf(middleCharactersSpan) / middleCharactersSpan.textContent.length;
    const selectableTextWidth = selectableTextSpans.reduce((totalWidth, selectableTextSpan) => totalWidth + textLengthOf(selectableTextSpan), 0);

    expect([...selectableText.childNodes].map((childNode) => childNode.nodeName)).toEqual(["tspan", "tspan", "tspan"]);
    expect(firstCharacterSpan.textContent).toBe("l");
    expect(lastCharacterSpan.textContent).toBe("h");
    expect(selectableTextSpans.map((selectableTextSpan) => selectableTextSpan.getAttribute("lengthAdjust"))).toEqual([
      "spacingAndGlyphs",
      "spacingAndGlyphs",
      "spacingAndGlyphs",
    ]);
    expect(selectableText.getAttribute("transform")).toMatch(new RegExp(`^translate\\(${visibleInvoiceImage.getAttribute("x")} `));
    expect(selectableTextWidth).toBeCloseTo(Number(visibleInvoiceImage.getAttribute("width")), 1);
    expect(textLengthOf(firstCharacterSpan)).toBeGreaterThan(middleCharacterWidth * 20);
    expect(textLengthOf(lastCharacterSpan)).toBeGreaterThan(middleCharacterWidth * 20);
  });

  it("renders the Lightning invoice expiry date when it is known", () => {
    const lightningInvoiceExpiresAt = Date.UTC(2026, 11, 14, 18, 0);
    const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({
      businessConfig,
      documentTranslations,
      invoice: {
        invoiceNumber: "2026-0003",
        clientName: "Acme",
        currencyAcronym: "USD",
        totalCents: 1000,
        paymentMethod: "lightning",
        bolt11: "lnbc1invoice",
        lightningInvoiceExpiresAt,
        lineItems: [],
      },
    });

    expect(invoiceHtmlDocument).toContain("Valid until");
    expect(invoiceHtmlDocument).toContain(
      new Date(lightningInvoiceExpiresAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
    );
  });

  it("omits the Lightning expiry line when the expiry date is unknown", () => {
    const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({
      businessConfig,
      documentTranslations,
      invoice: {
        invoiceNumber: "2026-0004",
        paymentMethod: "lightning",
        bolt11: "lnbc1invoice",
        lineItems: [],
      },
    });

    expect(invoiceHtmlDocument).not.toContain("Valid until");
  });

  it("escapes unsafe text values", () => {
    const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({
      businessConfig: { businessName: "<script>alert('issuer')</script>" },
      documentTranslations,
      invoice: {
        invoiceNumber: "2026-0003",
        clientName: "<img src=x onerror=alert(1)>",
        currencyAcronym: "USD",
        totalCents: 1000,
        paymentMethod: "bank",
        lineItems: [],
      },
    });

    expect(invoiceHtmlDocument).toContain("&lt;script&gt;alert(&#039;issuer&#039;)&lt;/script&gt;");
    expect(invoiceHtmlDocument).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(invoiceHtmlDocument).not.toContain("<img src=x onerror=alert(1)>");
  });
});
