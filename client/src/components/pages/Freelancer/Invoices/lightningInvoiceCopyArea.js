import {
  LIGHTNING_INVOICE_SELECTION_FONT_FAMILY,
  buildLightningInvoiceSelectionFont,
  calculateLightningInvoiceSelectionFontMetrics,
} from "./lightningInvoiceSelectionFont";

const CHARACTERS_PER_LINE = 52;
const VISIBLE_FONT_SIZE = 12;
const VISIBLE_LINE_HEIGHT = 18;
const VISIBLE_CHARACTER_WIDTH = 7.3;
const IMAGE_RESOLUTION_SCALE = 4;
const SELECTABLE_TEXT_COLOR = "rgba(243,244,246,0.01)";
const COPY_AREA_PADDING = 10;
const SELECTABLE_EDGE_CHARACTER_WIDTH = VISIBLE_CHARACTER_WIDTH * 5;

function isChromiumBasedBrowser() {
  return globalThis.navigator?.userAgentData?.brands?.some(({ brand }) => brand === "Chromium") ?? false;
}

function splitIntoLines(lightningInvoice) {
  return lightningInvoice.match(new RegExp(`.{1,${CHARACTERS_PER_LINE}}`, "g")) ?? [];
}

function drawLightningInvoiceImage(lightningInvoiceLines, imageWidth, imageHeight) {
  const canvas = document.createElement("canvas");
  canvas.width = imageWidth * IMAGE_RESOLUTION_SCALE;
  canvas.height = imageHeight * IMAGE_RESOLUTION_SCALE;

  const canvasContext = canvas.getContext("2d");
  canvasContext.scale(IMAGE_RESOLUTION_SCALE, IMAGE_RESOLUTION_SCALE);
  canvasContext.font = `${VISIBLE_FONT_SIZE}px monospace`;
  canvasContext.fillStyle = "#172016";
  canvasContext.textBaseline = "middle";
  lightningInvoiceLines.forEach((lightningInvoiceLine, lineIndex) => {
    [...lightningInvoiceLine].forEach((character, characterIndex) => {
      canvasContext.fillText(
        character,
        characterIndex * VISIBLE_CHARACTER_WIDTH,
        (lineIndex + 0.5) * VISIBLE_LINE_HEIGHT,
      );
    });
  });

  return canvas.toDataURL("image/png");
}

function measureCopyArea(lightningInvoice) {
  const lightningInvoiceLines = splitIntoLines(lightningInvoice);
  const imageWidth = Math.ceil(CHARACTERS_PER_LINE * VISIBLE_CHARACTER_WIDTH);
  const imageHeight = lightningInvoiceLines.length * VISIBLE_LINE_HEIGHT;
  const areaWidth = imageWidth + COPY_AREA_PADDING * 2;
  const areaHeight = imageHeight + COPY_AREA_PADDING * 2;
  const widensEdgeCharacters = isChromiumBasedBrowser();
  const selectionFontMetrics = calculateLightningInvoiceSelectionFontMetrics({
    characterCount: lightningInvoice.length,
    selectableWidth: imageWidth,
    selectableHeight: areaHeight,
    edgeCharacterWidth: widensEdgeCharacters ? SELECTABLE_EDGE_CHARACTER_WIDTH : 0,
  });

  return { lightningInvoiceLines, imageWidth, imageHeight, areaWidth, areaHeight, widensEdgeCharacters, selectionFontMetrics };
}

export function buildLightningInvoiceDocumentFont(lightningInvoice) {
  const { selectionFontMetrics, widensEdgeCharacters } = measureCopyArea(lightningInvoice);

  return {
    fontFamily: LIGHTNING_INVOICE_SELECTION_FONT_FAMILY,
    fontFile: buildLightningInvoiceSelectionFont({ ...selectionFontMetrics, widensEdgeCharacters }),
  };
}

export function buildLightningInvoiceCopyAreaMarkup(lightningInvoice, escapeHtml) {
  const {
    lightningInvoiceLines,
    imageWidth,
    imageHeight,
    areaWidth,
    areaHeight,
    selectionFontMetrics,
  } = measureCopyArea(lightningInvoice);
  const lightningInvoiceImage = drawLightningInvoiceImage(lightningInvoiceLines, imageWidth, imageHeight);

  return `
    <div style="height:${areaHeight}px;max-width:${areaWidth}px;">
      <span style="color:${SELECTABLE_TEXT_COLOR};display:block;font-family:${LIGHTNING_INVOICE_SELECTION_FONT_FAMILY};font-size:${selectionFontMetrics.fontSize}px;height:${areaHeight}px;line-height:${areaHeight}px;padding-left:${COPY_AREA_PADDING}px;white-space:nowrap;">${escapeHtml(lightningInvoice)}</span>
      <img src="${lightningInvoiceImage}" alt="" style="display:block;height:${imageHeight}px;margin-left:${COPY_AREA_PADDING}px;margin-top:-${imageHeight + COPY_AREA_PADDING}px;width:${imageWidth}px;">
    </div>
  `;
}
