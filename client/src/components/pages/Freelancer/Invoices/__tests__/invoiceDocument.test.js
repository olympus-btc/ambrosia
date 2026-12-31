import { buildFreelanceInvoiceDocumentFonts, buildFreelanceInvoiceHtmlDocument } from "../invoiceDocument";
import { LIGHTNING_INVOICE_SELECTION_FONT_FAMILY } from "../lightningInvoiceSelectionFont";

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
  lightningCopyInstructions: "To copy this invoice",
  lightningDesktopLabel: "Desktop",
  lightningDesktopCopyHint: "triple-click the box",
  lightningMobileLabel: "Mobile",
  lightningMobileCopyHint: "touch and hold the box",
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

const canvasContext = {
  scale: jest.fn(),
  fillText: jest.fn(),
  getImageData: jest.fn((left, top, width, height) => ({ data: new Uint8ClampedArray(width * height * 4).fill(255) })),
};
const visibleLightningInvoiceSelector = 'svg[aria-hidden="true"]';
const selectableLightningInvoiceSelector = `span[style*="font-family:${LIGHTNING_INVOICE_SELECTION_FONT_FAMILY}"]`;

describe("buildFreelanceInvoiceHtmlDocument", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext);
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

  it("draws the Lightning invoice as vector outlines over a single line of selectable text so no reader selects an image", () => {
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
    const visibleInvoice = parsedInvoiceDocument.querySelector(visibleLightningInvoiceSelector);
    const outlinedCharacters = canvasContext.fillText.mock.calls.map(([character]) => character);
    const outlineIds = [...visibleInvoice.querySelectorAll("path")].map((outline) => outline.id);
    const visibleCharacters = [...visibleInvoice.querySelectorAll("use")];
    const drawnInvoice = visibleCharacters
      .map((visibleCharacter) => outlinedCharacters[outlineIds.indexOf(visibleCharacter.getAttribute("href").slice(1))])
      .join("");

    expect(selectableTexts).toHaveLength(1);
    expect(selectableTexts[0].textContent).toBe(longLightningInvoice);
    expect(visibleInvoice.closest("section").querySelectorAll("img")).toHaveLength(0);
    expect(visibleCharacters[52].getAttribute("x")).toBe("0");
    expect(visibleCharacters[52].getAttribute("y")).toBe("18");
    expect(drawnInvoice).toBe(longLightningInvoice);
    expect(parsedInvoiceDocument.body.textContent.split(longLightningInvoice)).toHaveLength(2);
  });

  it("tells how to copy the Lightning invoice on desktop and on mobile", () => {
    const { copyArea } = buildLightningCopyArea("lnbc1invoice");
    const copyInstructions = [...copyArea.parentElement.nextElementSibling.querySelectorAll("p")].map((paragraph) => paragraph.textContent);

    expect(copyInstructions).toEqual([
      "To copy this invoice:",
      "Desktop: triple-click the box",
      "Mobile: touch and hold the box",
    ]);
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
    const visibleInvoice = parsedInvoiceDocument.querySelector(visibleLightningInvoiceSelector);
    const fontTableTags = Array.from(
      { length: (fontFile[4] << 8) | fontFile[5] },
      (_, tableIndex) => String.fromCharCode(...fontFile.slice(12 + tableIndex * 16, 16 + tableIndex * 16)),
    );

    const stretchedLine = selectableText.closest("svg");

    return { invoiceHtmlDocument, selectableText, stretchedLine, visibleInvoice, copyArea: stretchedLine.parentElement, fontFamily, fontFile, fontTableTags };
  }

  function useBrowserBrands(brands) {
    Object.defineProperty(window.navigator, "userAgentData", { value: brands && { brands }, configurable: true });
  }

  afterEach(() => {
    delete window.navigator.userAgentData;
  });

  it("stretches one line of selectable text over the whole visible invoice so Acrobat can select it anywhere in the box", () => {
    const lightningInvoice = `lnbc1${"q".repeat(340)}x7h`;
    const { fontFamily, selectableText, stretchedLine, visibleInvoice, copyArea } = buildLightningCopyArea(lightningInvoice);
    const lineHolder = selectableText.parentElement;

    expect(fontFamily).toBe(LIGHTNING_INVOICE_SELECTION_FONT_FAMILY);
    expect(selectableText.style.fontFamily).toBe(fontFamily);
    expect(selectableText.textContent).toBe(lightningInvoice);
    expect(selectableText.style.whiteSpace).toBe("nowrap");
    expect(selectableText.style.fontSize).toBe("64px");
    expect(selectableText.style.lineHeight).toBe("72px");
    expect(lineHolder.tagName).toBe("foreignObject");
    expect(stretchedLine.getAttribute("viewBox")).toBe(`0 0 ${lineHolder.getAttribute("width")} ${lineHolder.getAttribute("height")}`);
    expect(stretchedLine.getAttribute("preserveAspectRatio")).toBe("none");
    expect(stretchedLine.style.height).toBe(copyArea.style.height);
    expect(stretchedLine.style.width).toBe(visibleInvoice.style.width);
    expect(stretchedLine.style.marginLeft).toBe(visibleInvoice.style.marginLeft);
    expect(copyArea.firstElementChild).toBe(stretchedLine);
  });

  it("does not clip the stretched line so the PDF text is not cut at its own edges", () => {
    const { selectableText, stretchedLine } = buildLightningCopyArea("lnbc1invoice");

    expect(stretchedLine.style.overflow).toBe("visible");
    expect(selectableText.parentElement.style.overflow).toBe("visible");
  });

  it("prints the selectable Lightning invoice before the copy hint so iOS can select its last character", () => {
    const { invoiceHtmlDocument, selectableText, stretchedLine, visibleInvoice, copyArea } = buildLightningCopyArea("lnbc1invoice");
    const copyHintPosition = invoiceHtmlDocument.indexOf(documentTranslations.lightningCopyInstructions);

    expect(invoiceHtmlDocument.indexOf("lnbc1invoice</span>")).toBeLessThan(copyHintPosition);
    expect(copyArea.closest("section").getAttribute("style")).toContain("break-inside:avoid;");
    [copyArea, selectableText, stretchedLine, visibleInvoice].forEach((copyAreaElement) => {
      expect(copyAreaElement.style.position).toBe("");
      expect(copyAreaElement.style.transform).toBe("");
      expect(copyAreaElement.style.opacity).toBe("");
    });
  });

  it("keeps the copy instructions away from the right edge of the box so iOS does not select them with the invoice", () => {
    const { copyArea } = buildLightningCopyArea("lnbc1invoice");
    const copyInstructions = copyArea.parentElement.nextElementSibling;

    expect(copyInstructions.textContent).toContain(documentTranslations.lightningCopyInstructions);
    expect(copyInstructions.style.maxWidth).toBe("78%");
  });

  it("draws the QR code after the copy area so iOS does not take the copy area as part of the QR code figure", () => {
    const { copyArea } = buildLightningCopyArea("lnbc1invoice");
    const qrCode = copyArea.closest("section").querySelector('svg[role="img"]');

    expect(copyArea.compareDocumentPosition(qrCode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(copyArea.closest('div[style*="display:flex"]').getAttribute("style")).toContain("flex-direction:row-reverse;");
  });

  it("does not place unescaped Lightning invoice characters in the vector outlines", () => {
    const { invoiceHtmlDocument, selectableText } = buildLightningCopyArea('lnbc1"><script>');

    expect(selectableText.textContent).toBe('lnbc1"><script>');
    expect(invoiceHtmlDocument).not.toContain("<script>");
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
    expect(buildFreelanceInvoiceDocumentFonts(undefined)).toEqual([]);
  });

  it("widens the first and last selectable characters when a Chromium-based browser prints the PDF", () => {
    useBrowserBrands([{ brand: "Chromium", version: "149" }, { brand: "Google Chrome", version: "149" }]);
    const lightningInvoice = `lnbc1${"q".repeat(340)}x7h`;
    const { selectableText, fontTableTags } = buildLightningCopyArea(lightningInvoice);

    expect(fontTableTags).toContain("GSUB");
    expect(Number(selectableText.parentElement.getAttribute("width"))).toBeGreaterThan(lightningInvoice.length * 8);
  });

  it("keeps every selectable character the same width when a browser that loses substituted glyph text prints the PDF", () => {
    useBrowserBrands(undefined);
    const lightningInvoice = `lnbc1${"q".repeat(340)}x7h`;
    const { selectableText, fontTableTags } = buildLightningCopyArea(lightningInvoice);

    expect(fontTableTags).not.toContain("GSUB");
    expect(selectableText.parentElement.getAttribute("width")).toBe(String(lightningInvoice.length * 8));
  });

  it("draws narrower selection glyphs when Firefox prints the PDF", () => {
    const { fontFile } = buildLightningCopyArea("lnbc1invoice");
    jest.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (X11; Linux x86_64; rv:162.0) Gecko/20100101 Firefox/162.0");
    const { fontFile: firefoxFontFile, fontTableTags } = buildLightningCopyArea("lnbc1invoice");

    expect(fontTableTags).not.toContain("GSUB");
    expect(firefoxFontFile).toHaveLength(fontFile.length);
    expect(firefoxFontFile).not.toEqual(fontFile);
  });

  it("asks the browser to print the gray backgrounds because Firefox leaves them out by default", () => {
    const { invoiceHtmlDocument } = buildLightningCopyArea("lnbc1invoice");

    expect(invoiceHtmlDocument).toContain("print-color-adjust:exact");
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
