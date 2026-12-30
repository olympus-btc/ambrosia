import { buildFreelanceInvoiceDocumentFonts, buildFreelanceInvoiceHtmlDocument } from "../invoiceDocument";
import {
  LIGHTNING_INVOICE_SELECTION_FONT_FAMILY,
  calculateLightningInvoiceSelectionFontMetrics,
} from "../lightningInvoiceSelectionFont";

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
const selectableLightningInvoiceSelector = `span[style*="font-family:${LIGHTNING_INVOICE_SELECTION_FONT_FAMILY}"]`;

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
    const selectableTexts = [...parsedInvoiceDocument.querySelectorAll(selectableLightningInvoiceSelector)];
    const drawnInvoice = canvasContext.fillText.mock.calls.map(([character]) => character).join("");

    expect(selectableTexts).toHaveLength(1);
    expect(selectableTexts[0].textContent).toBe(longLightningInvoice);
    expect(parsedInvoiceDocument.querySelector('img[src="data:image/png;base64,invoice"]')).not.toBeNull();
    expect(drawnInvoice).toBe(longLightningInvoice);
    expect(parsedInvoiceDocument.body.textContent.split(longLightningInvoice)).toHaveLength(2);
    expect(invoiceHtmlDocument).toContain("Triple-click the box to copy");
  });

  function buildLightningCopyArea(lightningInvoice) {
    const invoice = {
      invoiceNumber: "2026-0006",
      paymentMethod: "lightning",
      bolt11: lightningInvoice,
      lineItems: [],
    };
    const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({ businessConfig, documentTranslations, invoice });
    const [{ fontFamily, fontFile }] = buildFreelanceInvoiceDocumentFonts(invoice);
    const parsedInvoiceDocument = new DOMParser().parseFromString(invoiceHtmlDocument, "text/html");
    const selectableText = parsedInvoiceDocument.querySelector(selectableLightningInvoiceSelector);
    const visibleInvoiceImage = parsedInvoiceDocument.querySelector('img[src="data:image/png;base64,invoice"]');
    const fontTableTags = Array.from(
      { length: (fontFile[4] << 8) | fontFile[5] },
      (_, tableIndex) => String.fromCharCode(...fontFile.slice(12 + tableIndex * 16, 16 + tableIndex * 16)),
    );

    return { invoiceHtmlDocument, selectableText, visibleInvoiceImage, copyArea: selectableText.parentElement, fontFamily, fontTableTags };
  }

  function useBrowserBrands(brands) {
    Object.defineProperty(window.navigator, "userAgentData", { value: brands && { brands }, configurable: true });
  }

  afterEach(() => {
    delete window.navigator.userAgentData;
  });

  it("lays the selectable Lightning invoice over the visible one in a font sized for this invoice", () => {
    const lightningInvoice = `lnbc1${"q".repeat(340)}x7h`;
    const { fontFamily, selectableText, visibleInvoiceImage, copyArea } = buildLightningCopyArea(lightningInvoice);

    expect(fontFamily).toBe(LIGHTNING_INVOICE_SELECTION_FONT_FAMILY);
    expect(selectableText.style.fontFamily).toBe(fontFamily);
    expect(selectableText.textContent).toBe(lightningInvoice);
    expect(selectableText.style.lineHeight).toBe(copyArea.style.height);
    expect(selectableText.style.paddingLeft).toBe(visibleInvoiceImage.style.marginLeft);
    expect(selectableText.style.whiteSpace).toBe("nowrap");
    expect(copyArea.firstElementChild).toBe(selectableText);
  });

  it("prints the selectable Lightning invoice before the copy hint so iOS can select its last character", () => {
    const { invoiceHtmlDocument, selectableText, visibleInvoiceImage, copyArea } = buildLightningCopyArea("lnbc1invoice");
    const copyHintPosition = invoiceHtmlDocument.indexOf(documentTranslations.lightningCopyHint);

    expect(invoiceHtmlDocument.indexOf("lnbc1invoice</span>")).toBeLessThan(copyHintPosition);
    expect(copyArea.closest("section").getAttribute("style")).toContain("break-inside:avoid;");
    [copyArea, selectableText, visibleInvoiceImage].forEach((copyAreaElement) => {
      expect(copyAreaElement.style.position).toBe("");
      expect(copyAreaElement.style.transform).toBe("");
      expect(copyAreaElement.style.opacity).toBe("");
    });
  });

  it("keeps the selection font out of the HTML because the content security policy blocks inline styles and data fonts", () => {
    const { invoiceHtmlDocument } = buildLightningCopyArea("lnbc1invoice");

    expect(invoiceHtmlDocument).not.toContain("<style");
    expect(invoiceHtmlDocument).not.toContain("@font-face");
    expect(invoiceHtmlDocument).not.toContain("data:font");
  });

  it("needs no document fonts when the invoice has no Lightning invoice to copy", () => {
    expect(buildFreelanceInvoiceDocumentFonts({ paymentMethod: "bank", bolt11: "lnbc1invoice" })).toEqual([]);
    expect(buildFreelanceInvoiceDocumentFonts({ paymentMethod: "lightning" })).toEqual([]);
    expect(buildFreelanceInvoiceDocumentFonts({ paymentMethod: "lightning", bolt11: "lnbc1invoice", status: "paid" })).toEqual([]);
    expect(buildFreelanceInvoiceDocumentFonts(undefined)).toEqual([]);
  });

  it("widens the first and last selectable characters when a Chromium-based browser prints the PDF", () => {
    useBrowserBrands([{ brand: "Chromium", version: "149" }, { brand: "Google Chrome", version: "149" }]);
    const lightningInvoice = `lnbc1${"q".repeat(340)}x7h`;
    const { selectableText, visibleInvoiceImage, copyArea, fontTableTags } = buildLightningCopyArea(lightningInvoice);
    const selectionFontMetrics = calculateLightningInvoiceSelectionFontMetrics({
      characterCount: lightningInvoice.length,
      selectableWidth: parseFloat(visibleInvoiceImage.style.width),
      selectableHeight: parseFloat(copyArea.style.height),
      edgeCharacterWidth: 7.3 * 5,
    });

    expect(fontTableTags).toContain("GSUB");
    expect(selectableText.style.fontSize).toBe(`${selectionFontMetrics.fontSize}px`);
  });

  it("keeps every selectable character the same width when a browser that loses substituted glyph text prints the PDF", () => {
    useBrowserBrands(undefined);
    const lightningInvoice = `lnbc1${"q".repeat(340)}x7h`;
    const { selectableText, visibleInvoiceImage, copyArea, fontTableTags } = buildLightningCopyArea(lightningInvoice);
    const selectionFontMetrics = calculateLightningInvoiceSelectionFontMetrics({
      characterCount: lightningInvoice.length,
      selectableWidth: parseFloat(visibleInvoiceImage.style.width),
      selectableHeight: parseFloat(copyArea.style.height),
      edgeCharacterWidth: 0,
    });

    expect(fontTableTags).not.toContain("GSUB");
    expect(selectableText.style.fontSize).toBe(`${selectionFontMetrics.fontSize}px`);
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

  it("shows the payment instead of the payment instructions when the invoice is paid", () => {
    ["bank", "lightning"].forEach((paymentMethod) => {
      const invoiceHtmlDocument = buildFreelanceInvoiceHtmlDocument({
        businessConfig,
        documentTranslations: {
          ...documentTranslations,
          paid: "Paid",
          paidWith: "Paid with",
          paidAt: "Payment date",
          paymentReference: "Reference",
        },
        paidWithMethodLabel: "Cash",
        invoice: {
          invoiceNumber: "2026-0006",
          status: "paid",
          paymentMethod,
          bolt11: "lnbc1invoice",
          payoutSnapshot: JSON.stringify({ clabe: "012345678901234567" }),
          payment: { paymentMethodName: "Cash", transactionId: "<receipt-7>", paidAt: "2026-12-17T10:30:00" },
          lineItems: [],
        },
      });

      expect(invoiceHtmlDocument).toContain("Paid with");
      expect(invoiceHtmlDocument).toContain("Cash");
      expect(invoiceHtmlDocument).toContain("&lt;receipt-7&gt;");
      expect(invoiceHtmlDocument).not.toContain("lnbc1invoice");
      expect(invoiceHtmlDocument).not.toContain("012345678901234567");
      expect(invoiceHtmlDocument).not.toContain("<svg");
    });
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
