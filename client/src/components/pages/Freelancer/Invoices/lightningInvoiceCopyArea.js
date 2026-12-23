const CHARACTERS_PER_LINE = 52;
const VISIBLE_FONT_SIZE = 12;
const VISIBLE_LINE_HEIGHT = 18;
const VISIBLE_CHARACTER_WIDTH = 7.3;
const MONOSPACE_CHARACTER_WIDTH_RATIO = 0.602;
const IMAGE_RESOLUTION_SCALE = 4;
const SELECTABLE_TEXT_OPACITY = 0.01;
const COPY_AREA_PADDING = 10;
const SELECTABLE_EDGE_CHARACTER_WIDTH = VISIBLE_CHARACTER_WIDTH * 5;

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

export function buildLightningInvoiceCopyAreaMarkup(lightningInvoice, escapeHtml) {
  const lightningInvoiceLines = splitIntoLines(lightningInvoice);
  const imageWidth = Math.ceil(CHARACTERS_PER_LINE * VISIBLE_CHARACTER_WIDTH);
  const imageHeight = lightningInvoiceLines.length * VISIBLE_LINE_HEIGHT;
  const areaWidth = imageWidth + COPY_AREA_PADDING * 2;
  const areaHeight = imageHeight + COPY_AREA_PADDING * 2;
  const lightningInvoiceImage = drawLightningInvoiceImage(lightningInvoiceLines, imageWidth, imageHeight);
  const firstCharacter = lightningInvoice.slice(0, 1);
  const middleCharacters = lightningInvoice.slice(1, -1);
  const lastCharacter = lightningInvoice.slice(-1);
  const middleCharactersWidth = imageWidth - SELECTABLE_EDGE_CHARACTER_WIDTH * 2;
  const selectableFontSize = middleCharactersWidth / (middleCharacters.length * MONOSPACE_CHARACTER_WIDTH_RATIO);
  const selectableVerticalScale = areaHeight / selectableFontSize;
  const edgeCharacterTextLength = SELECTABLE_EDGE_CHARACTER_WIDTH.toFixed(2);

  return `
    <svg viewBox="0 0 ${areaWidth} ${areaHeight}" style="display:block;height:auto;max-width:${areaWidth}px;width:100%;">
      <image href="${lightningInvoiceImage}" x="${COPY_AREA_PADDING}" y="${COPY_AREA_PADDING}" width="${imageWidth}" height="${imageHeight}"/>
      <text transform="translate(${COPY_AREA_PADDING} ${(areaHeight * 0.8).toFixed(2)}) scale(1 ${selectableVerticalScale.toFixed(4)})" fill="#f3f4f6" fill-opacity="${SELECTABLE_TEXT_OPACITY}" font-family="monospace" font-size="${selectableFontSize.toFixed(4)}"><tspan textLength="${edgeCharacterTextLength}" lengthAdjust="spacingAndGlyphs">${escapeHtml(firstCharacter)}</tspan><tspan textLength="${middleCharactersWidth.toFixed(2)}" lengthAdjust="spacingAndGlyphs">${escapeHtml(middleCharacters)}</tspan><tspan textLength="${edgeCharacterTextLength}" lengthAdjust="spacingAndGlyphs">${escapeHtml(lastCharacter)}</tspan></text>
    </svg>
  `;
}
