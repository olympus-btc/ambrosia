import {
  SELECTION_FONT_SIZE,
  SELECTION_LINE_HEIGHT,
  buildLightningInvoiceSelectionFont,
  calculateSelectionLineMetrics,
} from "../lightningInvoiceSelectionFont";

const visibleInvoiceWidth = 380;
const edgeCharacterWidth = 7.3 * 5;

function lineMetricsFor(characterCount, widenedEdgeCharacterWidth = edgeCharacterWidth) {
  return calculateSelectionLineMetrics({
    characterCount,
    selectableWidth: visibleInvoiceWidth,
    edgeCharacterWidth: widenedEdgeCharacterWidth,
  });
}

function readFontTables(fontFile) {
  const fontView = new DataView(fontFile.buffer, fontFile.byteOffset, fontFile.byteLength);
  const tableCount = fontView.getUint16(4);
  return Object.fromEntries(Array.from({ length: tableCount }, (_, tableIndex) => {
    const recordOffset = 12 + tableIndex * 16;
    const tag = String.fromCharCode(...fontFile.slice(recordOffset, recordOffset + 4));
    const tableOffset = fontView.getUint32(recordOffset + 8);
    const tableLength = fontView.getUint32(recordOffset + 12);
    return [tag, new DataView(fontFile.buffer, fontFile.byteOffset + tableOffset, tableLength)];
  }));
}

function glyphIdForCharacter(characterToGlyphTable, character) {
  const subtable = characterToGlyphTable.getUint32(8);
  const segmentCount = characterToGlyphTable.getUint16(subtable + 6) / 2;
  const endCodesOffset = subtable + 14;
  const startCodesOffset = endCodesOffset + segmentCount * 2 + 2;
  const glyphIdDeltasOffset = startCodesOffset + segmentCount * 2;
  const characterCode = character.charCodeAt(0);
  for (let segmentIndex = 0; segmentIndex < segmentCount; segmentIndex += 1) {
    const endCode = characterToGlyphTable.getUint16(endCodesOffset + segmentIndex * 2);
    const startCode = characterToGlyphTable.getUint16(startCodesOffset + segmentIndex * 2);
    if (characterCode >= startCode && characterCode <= endCode) {
      return (characterCode + characterToGlyphTable.getUint16(glyphIdDeltasOffset + segmentIndex * 2)) & 0xffff;
    }
  }
  return 0;
}

function tableContainsTag(table, tag) {
  const tableText = String.fromCharCode(...new Uint8Array(table.buffer, table.byteOffset, table.byteLength));
  return tableText.includes(tag);
}

function advanceInPixels(fontTables, glyphId) {
  return (fontTables.hmtx.getUint16(glyphId * 4) / fontTables.head.getUint16(18)) * SELECTION_FONT_SIZE;
}

describe("calculateSelectionLineMetrics", () => {
  it.each([104, 250, 346, 500, 1199])("leaves the edges of a %i character invoice five visible columns wide once the line is stretched", (characterCount) => {
    const { wideCharacterWidth, lineWidth } = lineMetricsFor(characterCount);
    const horizontalScale = visibleInvoiceWidth / lineWidth;

    expect(Number.isInteger(wideCharacterWidth)).toBe(true);
    expect(lineWidth).toBe((characterCount - 2) * 8 + wideCharacterWidth * 2);
    expect(Math.abs(wideCharacterWidth * horizontalScale - edgeCharacterWidth)).toBeLessThan(1.5);
  });

  it.each([12, 346, 2000])("gives the %i characters the same whole pixel width when the edges are not widened", (characterCount) => {
    expect(lineMetricsFor(characterCount, 0)).toEqual({ wideCharacterWidth: 8, lineWidth: characterCount * 8 });
  });

  it("keeps the wide glyphs inside the TrueType range for very long invoices", () => {
    const { wideCharacterWidth } = lineMetricsFor(5000);
    const fontTables = readFontTables(buildLightningInvoiceSelectionFont({ wideCharacterWidth, widensEdgeCharacters: true }));

    expect(fontTables.hhea.getUint16(10)).toBeLessThanOrEqual(32767);
    expect(advanceInPixels(fontTables, fontTables.maxp.getUint16(4) - 1)).toBe(wideCharacterWidth);
  });
});

describe("buildLightningInvoiceSelectionFont", () => {
  it("builds a TrueType font whose first and last characters turn wide through contextual alternates", () => {
    const { wideCharacterWidth } = lineMetricsFor(346);
    const fontTables = readFontTables(buildLightningInvoiceSelectionFont({ wideCharacterWidth, widensEdgeCharacters: true }));
    const narrowGlyphIdForL = glyphIdForCharacter(fontTables.cmap, "l");
    const narrowGlyphIdForUppercaseQ = glyphIdForCharacter(fontTables.cmap, "Q");
    const glyphCount = fontTables.maxp.getUint16(4);

    expect(Object.keys(fontTables).sort()).toEqual(["GSUB", "OS/2", "cmap", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "name", "post"]);
    expect(narrowGlyphIdForL).toBeGreaterThan(0);
    expect(narrowGlyphIdForUppercaseQ).toBeGreaterThan(0);
    expect(advanceInPixels(fontTables, narrowGlyphIdForL)).toBe(8);
    expect(advanceInPixels(fontTables, glyphCount - 1)).toBe(wideCharacterWidth);
    expect(tableContainsTag(fontTables.GSUB, "calt")).toBe(true);
  });

  it("declares the height of an ordinary font because Acrobat ignores taller ones and only selects a thin strip", () => {
    const fontTables = readFontTables(buildLightningInvoiceSelectionFont({ wideCharacterWidth: 8, widensEdgeCharacters: false }));
    const unitsPerEm = fontTables.head.getUint16(18);
    const ascent = fontTables.hhea.getInt16(4) / unitsPerEm;
    const descent = -fontTables.hhea.getInt16(6) / unitsPerEm;

    expect(ascent).toBe(0.875);
    expect(descent).toBe(0.25);
    expect((ascent + descent) * SELECTION_FONT_SIZE).toBe(SELECTION_LINE_HEIGHT);
  });

  it("leaves out the contextual alternates when the edges are not widened so every glyph keeps its own character", () => {
    const fontTables = readFontTables(buildLightningInvoiceSelectionFont({ wideCharacterWidth: 8, widensEdgeCharacters: false }));

    expect(Object.keys(fontTables)).not.toContain("GSUB");
    expect(glyphIdForCharacter(fontTables.cmap, "l")).toBeGreaterThan(0);
  });
});

describe("buildLightningInvoiceSelectionFont glyph shape", () => {
  it.each([
    ["at the full width so iOS keeps the last character and Android highlights it whole", undefined, 1],
    ["at half the width because Firefox measures the glyph by its control point", 1 / 2, 1 / 2],
  ])("curves every glyph with a control point %s", (_, outlineWidthRatio, expectedReach) => {
    const { wideCharacterWidth } = lineMetricsFor(346);
    const fontTables = readFontTables(buildLightningInvoiceSelectionFont({ wideCharacterWidth, widensEdgeCharacters: true, outlineWidthRatio }));
    const narrowGlyphId = glyphIdForCharacter(fontTables.cmap, "l");
    const wideGlyphId = fontTables.maxp.getUint16(4) - 1;

    [narrowGlyphId, wideGlyphId].forEach((glyphId) => {
      const outlineWidth = Math.round(fontTables.hmtx.getUint16(glyphId * 4) * expectedReach);
      const glyphOffset = fontTables.loca.getUint32(glyphId * 4);
      const pointFlags = [14, 15, 16].map((flagOffset) => fontTables.glyf.getUint8(glyphOffset + flagOffset));

      expect(fontTables.glyf.getInt16(glyphOffset + 6)).toBe(Math.round(outlineWidth / 2));
      expect(pointFlags).toEqual([1, 1, 0]);
      expect(fontTables.glyf.getInt16(glyphOffset + 21)).toBe(outlineWidth);
    });
  });
});
