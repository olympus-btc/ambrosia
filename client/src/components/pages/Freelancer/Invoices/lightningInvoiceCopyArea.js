import { buildCharacterOutlinePath } from "./characterOutline";
import {
  LIGHTNING_INVOICE_SELECTION_FONT_FAMILY,
  SELECTION_FONT_SIZE,
  SELECTION_LINE_HEIGHT,
  buildLightningInvoiceSelectionFont,
  calculateSelectionLineMetrics,
} from "./lightningInvoiceSelectionFont";

const CHARACTERS_PER_LINE = 52;
const VISIBLE_FONT_SIZE = 12;
const VISIBLE_LINE_HEIGHT = 18;
const VISIBLE_CHARACTER_WIDTH = 7.3;
const VISIBLE_TEXT_COLOR = "#172016";
const VISIBLE_CHARACTER_ID_PREFIX = "lightning-invoice-character-";
const SELECTABLE_TEXT_COLOR = "rgba(243,244,246,0.01)";
const COPY_AREA_PADDING = 10;
const SELECTABLE_EDGE_CHARACTER_WIDTH = VISIBLE_CHARACTER_WIDTH * 5;
const FIREFOX_OUTLINE_WIDTH_RATIO = 1 / 2;

function isChromiumBasedBrowser() {
  return globalThis.navigator?.userAgentData?.brands?.some(({ brand }) => brand === "Chromium") ?? false;
}

function isFirefoxBrowser() {
  return globalThis.navigator?.userAgent?.includes("Firefox/") ?? false;
}

function splitIntoLines(lightningInvoice) {
  return lightningInvoice.match(new RegExp(`.{1,${CHARACTERS_PER_LINE}}`, "g")) ?? [];
}

function buildVisibleLightningInvoiceMarkup(lightningInvoiceLines, imageWidth, imageHeight) {
  const characters = [...new Set(lightningInvoiceLines.join(""))];
  const characterOutlines = characters.map((character, characterId) => {
    const outlinePath = buildCharacterOutlinePath({
      character,
      width: VISIBLE_CHARACTER_WIDTH,
      height: VISIBLE_LINE_HEIGHT,
      fontSize: VISIBLE_FONT_SIZE,
      color: VISIBLE_TEXT_COLOR,
    });
    return `<path id="${VISIBLE_CHARACTER_ID_PREFIX}${characterId}" d="${outlinePath}"/>`;
  });
  const characterPlacements = lightningInvoiceLines.flatMap((lightningInvoiceLine, lineIndex) => (
    [...lightningInvoiceLine].map((character, characterIndex) => (
      `<use href="#${VISIBLE_CHARACTER_ID_PREFIX}${characters.indexOf(character)}" x="${Number((characterIndex * VISIBLE_CHARACTER_WIDTH).toFixed(1))}" y="${lineIndex * VISIBLE_LINE_HEIGHT}"/>`
    ))
  ));

  return `<svg aria-hidden="true" viewBox="0 0 ${imageWidth} ${imageHeight}" style="display:block;fill:${VISIBLE_TEXT_COLOR};fill-rule:evenodd;height:${imageHeight}px;margin-left:${COPY_AREA_PADDING}px;margin-top:-${imageHeight + COPY_AREA_PADDING}px;width:${imageWidth}px;"><defs>${characterOutlines.join("")}</defs>${characterPlacements.join("")}</svg>`;
}

function measureCopyArea(lightningInvoice) {
  const lightningInvoiceLines = splitIntoLines(lightningInvoice);
  const imageWidth = Math.ceil(CHARACTERS_PER_LINE * VISIBLE_CHARACTER_WIDTH);
  const imageHeight = lightningInvoiceLines.length * VISIBLE_LINE_HEIGHT;
  const areaWidth = imageWidth + COPY_AREA_PADDING * 2;
  const areaHeight = imageHeight + COPY_AREA_PADDING * 2;
  const widensEdgeCharacters = isChromiumBasedBrowser();
  const { wideCharacterWidth, lineWidth } = calculateSelectionLineMetrics({
    characterCount: lightningInvoice.length,
    selectableWidth: imageWidth,
    edgeCharacterWidth: widensEdgeCharacters ? SELECTABLE_EDGE_CHARACTER_WIDTH : 0,
  });

  return { lightningInvoiceLines, imageWidth, imageHeight, areaWidth, areaHeight, widensEdgeCharacters, wideCharacterWidth, lineWidth };
}

function buildSelectableLightningInvoiceMarkup({ selectableText, imageWidth, areaHeight, lineWidth }) {
  return `<svg preserveAspectRatio="none" role="presentation" viewBox="0 0 ${lineWidth} ${SELECTION_LINE_HEIGHT}" style="display:block;height:${areaHeight}px;margin-left:${COPY_AREA_PADDING}px;overflow:visible;width:${imageWidth}px;"><foreignObject height="${SELECTION_LINE_HEIGHT}" style="overflow:visible;" width="${lineWidth}"><span style="color:${SELECTABLE_TEXT_COLOR};display:block;font-family:${LIGHTNING_INVOICE_SELECTION_FONT_FAMILY};font-size:${SELECTION_FONT_SIZE}px;line-height:${SELECTION_LINE_HEIGHT}px;white-space:nowrap;">${selectableText}</span></foreignObject></svg>`;
}

export function buildLightningInvoiceDocumentFont(lightningInvoice) {
  const { wideCharacterWidth, widensEdgeCharacters } = measureCopyArea(lightningInvoice);

  return {
    fontFamily: LIGHTNING_INVOICE_SELECTION_FONT_FAMILY,
    fontFile: buildLightningInvoiceSelectionFont({
      wideCharacterWidth,
      widensEdgeCharacters,
      outlineWidthRatio: isFirefoxBrowser() ? FIREFOX_OUTLINE_WIDTH_RATIO : 1,
    }),
  };
}

export function buildLightningInvoiceCopyAreaMarkup(lightningInvoice, escapeHtml) {
  const { lightningInvoiceLines, imageWidth, imageHeight, areaWidth, areaHeight, lineWidth } = measureCopyArea(lightningInvoice);

  return `
    <div style="height:${areaHeight}px;max-width:${areaWidth}px;">
      ${buildSelectableLightningInvoiceMarkup({ selectableText: escapeHtml(lightningInvoice), imageWidth, areaHeight, lineWidth })}
      ${buildVisibleLightningInvoiceMarkup(lightningInvoiceLines, imageWidth, imageHeight)}
    </div>
  `;
}
