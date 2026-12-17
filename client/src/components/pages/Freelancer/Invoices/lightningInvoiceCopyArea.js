const CHARACTERS_PER_LINE = 52;
const VISIBLE_FONT_SIZE = 12;
const VISIBLE_LINE_HEIGHT = 18;
const VISIBLE_CHARACTER_WIDTH = 7.3;
const MONOSPACE_CHARACTER_WIDTH_RATIO = 0.602;
const IMAGE_RESOLUTION_SCALE = 4;
const SELECTABLE_TEXT_OPACITY = 0.01;

function splitIntoLines(lightningInvoice) {
  return lightningInvoice.match(new RegExp(`.{1,${CHARACTERS_PER_LINE}}`, "g")) ?? [];
}

function drawLightningInvoiceImage(lightningInvoiceLines, areaWidth, areaHeight) {
  const canvas = document.createElement("canvas");
  canvas.width = areaWidth * IMAGE_RESOLUTION_SCALE;
  canvas.height = areaHeight * IMAGE_RESOLUTION_SCALE;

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
  const areaWidth = Math.ceil(CHARACTERS_PER_LINE * VISIBLE_CHARACTER_WIDTH);
  const areaHeight = lightningInvoiceLines.length * VISIBLE_LINE_HEIGHT;
  const lightningInvoiceImage = drawLightningInvoiceImage(lightningInvoiceLines, areaWidth, areaHeight);
  const selectableFontSize = areaWidth / (lightningInvoice.length * MONOSPACE_CHARACTER_WIDTH_RATIO);
  const selectableVerticalScale = areaHeight / selectableFontSize;

  return `
    <svg viewBox="0 0 ${areaWidth} ${areaHeight}" style="display:block;height:auto;max-width:${areaWidth}px;width:100%;">
      <image href="${lightningInvoiceImage}" width="${areaWidth}" height="${areaHeight}"/>
      <text transform="translate(0 ${(areaHeight * 0.8).toFixed(2)}) scale(1 ${selectableVerticalScale.toFixed(4)})" fill="#f3f4f6" fill-opacity="${SELECTABLE_TEXT_OPACITY}" font-family="monospace" font-size="${selectableFontSize.toFixed(4)}">${escapeHtml(lightningInvoice)}</text>
    </svg>
  `;
}
