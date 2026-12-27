import {
  buildLightningInvoiceSelectionFont,
  calculateLightningInvoiceSelectionFontMetrics,
  encodeFontAsBase64,
} from "../lightningInvoiceSelectionFont";

const visibleInvoiceWidth = 380;
const edgeCharacterWidth = 7.3 * 5;
const visibleCharacterWidth = 7.3;

function copyAreaHeightFor(characterCount) {
  return Math.ceil(characterCount / 52) * 18 + 20;
}

function metricsFor(characterCount, widenedEdgeCharacterWidth = edgeCharacterWidth) {
  return calculateLightningInvoiceSelectionFontMetrics({
    characterCount,
    selectableWidth: visibleInvoiceWidth,
    selectableHeight: copyAreaHeightFor(characterCount),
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

describe("calculateLightningInvoiceSelectionFontMetrics", () => {
  it.each([250, 346, 500, 712])("keeps the %i character invoice line as wide as the visible invoice with narrow characters an eighth of an em apart", (characterCount) => {
    const metrics = metricsFor(characterCount);
    const narrowCharacterWidth = (metrics.narrowAdvance / metrics.unitsPerEm) * metrics.fontSize;
    const wideCharacterWidth = (metrics.wideAdvance / metrics.unitsPerEm) * metrics.fontSize;
    const lineWidth = narrowCharacterWidth * (characterCount - 2) + wideCharacterWidth * 2;

    expect(metrics.narrowAdvance / metrics.unitsPerEm).toBe(1 / 8);
    expect(Number.isInteger(metrics.fontSize * 4)).toBe(true);
    expect(Math.abs(lineWidth - visibleInvoiceWidth)).toBeLessThan(1);
    expect(wideCharacterWidth).toBeGreaterThan(visibleCharacterWidth * 4);
  });

  it.each([105, 250, 346, 712])("keeps the %i character invoice line within a visible column of the visible invoice when every character has the same width", (characterCount) => {
    const metrics = metricsFor(characterCount, 0);
    const lineWidth = (metrics.narrowAdvance / metrics.unitsPerEm) * metrics.fontSize * characterCount;

    expect(lineWidth).toBeLessThanOrEqual(visibleInvoiceWidth);
    expect(visibleInvoiceWidth - lineWidth).toBeLessThan(visibleCharacterWidth);
  });

  it("keeps every glyph coordinate inside the TrueType range", () => {
    [250, 346, 712, 1500].forEach((characterCount) => {
      const metrics = metricsFor(characterCount);

      expect(metrics.ascent + metrics.descent).toBeLessThanOrEqual(32767);
      expect(metrics.wideAdvance).toBeLessThanOrEqual(32767);
    });
  });
});

describe("buildLightningInvoiceSelectionFont", () => {
  it("builds a TrueType font whose first and last characters turn wide through contextual alternates", () => {
    const metrics = metricsFor(346);
    const fontTables = readFontTables(buildLightningInvoiceSelectionFont({ ...metrics, widensEdgeCharacters: true }));
    const narrowGlyphIdForL = glyphIdForCharacter(fontTables.cmap, "l");
    const narrowGlyphIdForUppercaseQ = glyphIdForCharacter(fontTables.cmap, "Q");
    const glyphCount = fontTables.maxp.getUint16(4);
    const lastGlyphAdvance = fontTables.hmtx.getUint16((glyphCount - 1) * 4);

    expect(Object.keys(fontTables).sort()).toEqual(["GSUB", "OS/2", "cmap", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "name", "post"]);
    expect(fontTables.head.getUint16(18)).toBe(metrics.unitsPerEm);
    expect(narrowGlyphIdForL).toBeGreaterThan(0);
    expect(narrowGlyphIdForUppercaseQ).toBeGreaterThan(0);
    expect(fontTables.hmtx.getUint16(narrowGlyphIdForL * 4)).toBe(metrics.narrowAdvance);
    expect(lastGlyphAdvance).toBe(metrics.wideAdvance);
    expect(tableContainsTag(fontTables.GSUB, "calt")).toBe(true);
  });
});

describe("buildLightningInvoiceSelectionFont glyph shape", () => {
  it("curves every glyph halfway across its width with a control point at the full width so iOS keeps the last character and Android highlights it whole", () => {
    const metrics = metricsFor(346);
    const fontTables = readFontTables(buildLightningInvoiceSelectionFont({ ...metrics, widensEdgeCharacters: true }));
    const glyphCount = fontTables.maxp.getUint16(4);
    const narrowGlyphId = glyphIdForCharacter(fontTables.cmap, "l");
    const wideGlyphId = glyphCount - 1;

    [[narrowGlyphId, metrics.narrowAdvance], [wideGlyphId, metrics.wideAdvance]].forEach(([glyphId, advance]) => {
      const glyphOffset = fontTables.loca.getUint32(glyphId * 4);
      const pointFlags = [14, 15, 16].map((flagOffset) => fontTables.glyf.getUint8(glyphOffset + flagOffset));

      expect(fontTables.glyf.getInt16(glyphOffset + 6)).toBe(Math.round(advance / 2));
      expect(pointFlags).toEqual([1, 1, 0]);
      expect(fontTables.glyf.getInt16(glyphOffset + 21)).toBe(advance);
    });
  });
});

describe("buildLightningInvoiceSelectionFont without widened edges", () => {
  it("leaves out the contextual alternates so every glyph keeps its own character", () => {
    const fontTables = readFontTables(buildLightningInvoiceSelectionFont({ ...metricsFor(346, 0), widensEdgeCharacters: false }));

    expect(Object.keys(fontTables)).not.toContain("GSUB");
    expect(glyphIdForCharacter(fontTables.cmap, "l")).toBeGreaterThan(0);
  });
});

describe("encodeFontAsBase64", () => {
  it("encodes every font byte", () => {
    const fontFile = Uint8Array.from([0, 1, 127, 128, 255]);

    expect([...atob(encodeFontAsBase64(fontFile))].map((character) => character.charCodeAt(0))).toEqual([0, 1, 127, 128, 255]);
  });
});
