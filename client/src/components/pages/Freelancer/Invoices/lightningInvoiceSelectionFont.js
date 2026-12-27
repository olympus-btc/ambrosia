export const LIGHTNING_INVOICE_SELECTION_FONT_FAMILY = "LightningInvoiceSelectionLayer";

const SELECTABLE_CHARACTER_RANGES = [["0", "9"], ["A", "Z"], ["a", "z"]];
const NARROW_ADVANCE_IN_EM = 1 / 8;
const NARROW_CHARACTER_WIDTH_STEP = 1 / 32;
const MAXIMUM_GLYPH_COORDINATE = 32000;
const MAXIMUM_UNITS_PER_EM = 16384;
const MINIMUM_UNITS_PER_EM = 16;
const ON_CURVE_POINT = 1;
const OFF_CURVE_CONTROL_POINT = 0;

function listSelectableCharacters() {
  return SELECTABLE_CHARACTER_RANGES.flatMap(([firstCharacter, lastCharacter]) => {
    const firstCode = firstCharacter.charCodeAt(0);
    const lastCode = lastCharacter.charCodeAt(0);
    return Array.from({ length: lastCode - firstCode + 1 }, (_, offset) => String.fromCharCode(firstCode + offset));
  });
}

function uint16(value) {
  return [(value >> 8) & 0xff, value & 0xff];
}

function int16(value) {
  return uint16(value & 0xffff);
}

function uint32(value) {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function tagBytes(tag) {
  return [...tag].map((character) => character.charCodeAt(0));
}

function padToFourBytes(bytes) {
  const paddingLength = (4 - (bytes.length % 4)) % 4;
  return [...bytes, ...new Array(paddingLength).fill(0)];
}

function calculateTableChecksum(bytes) {
  const paddedBytes = padToFourBytes(bytes);
  let checksum = 0;
  for (let byteIndex = 0; byteIndex < paddedBytes.length; byteIndex += 4) {
    const word = paddedBytes[byteIndex] * 0x1000000
      + paddedBytes[byteIndex + 1] * 0x10000
      + paddedBytes[byteIndex + 2] * 0x100
      + paddedBytes[byteIndex + 3];
    checksum = (checksum + word) % 0x100000000;
  }
  return checksum;
}

function buildCurvedSelectionGlyph(width, ascent, descent) {
  const curveReach = Math.round(width / 2);
  return padToFourBytes([
    ...int16(1), ...int16(0), ...int16(-descent), ...int16(curveReach), ...int16(ascent),
    ...uint16(2), ...uint16(0), ON_CURVE_POINT, ON_CURVE_POINT, OFF_CURVE_CONTROL_POINT,
    ...int16(0), ...int16(0), ...int16(width),
    ...int16(-descent), ...int16(ascent + descent), ...int16(-ascent),
  ]);
}

function buildCharacterToGlyphTable(narrowGlyphIdByCharacter) {
  const segments = SELECTABLE_CHARACTER_RANGES.map(([firstCharacter, lastCharacter]) => ({
    startCode: firstCharacter.charCodeAt(0),
    endCode: lastCharacter.charCodeAt(0),
    glyphIdDelta: (narrowGlyphIdByCharacter.get(firstCharacter) - firstCharacter.charCodeAt(0)) & 0xffff,
  }));
  segments.push({ startCode: 0xffff, endCode: 0xffff, glyphIdDelta: 1 });
  const segmentCount = segments.length;
  const entrySelector = Math.floor(Math.log2(segmentCount));
  const searchRange = 2 * 2 ** entrySelector;
  const subtableBody = [
    ...uint16(segmentCount * 2), ...uint16(searchRange), ...uint16(entrySelector), ...uint16(segmentCount * 2 - searchRange),
    ...segments.flatMap((segment) => uint16(segment.endCode)),
    ...uint16(0),
    ...segments.flatMap((segment) => uint16(segment.startCode)),
    ...segments.flatMap((segment) => uint16(segment.glyphIdDelta)),
    ...segments.flatMap(() => uint16(0)),
  ];
  const subtable = [...uint16(4), ...uint16(subtableBody.length + 6), ...uint16(0), ...subtableBody];
  return [...uint16(0), ...uint16(1), ...uint16(3), ...uint16(1), ...uint32(12), ...subtable];
}

function buildCoverageTable(glyphIds) {
  const sortedGlyphIds = [...glyphIds].sort((first, second) => first - second);
  return [...uint16(1), ...uint16(sortedGlyphIds.length), ...sortedGlyphIds.flatMap(uint16)];
}

function buildSingleSubstitutionLookup(substituteByGlyphId) {
  const sourceGlyphIds = [...substituteByGlyphId.keys()].sort((first, second) => first - second);
  const coverageOffset = 6 + sourceGlyphIds.length * 2;
  const subtable = [
    ...uint16(2), ...uint16(coverageOffset), ...uint16(sourceGlyphIds.length),
    ...sourceGlyphIds.flatMap((glyphId) => uint16(substituteByGlyphId.get(glyphId))),
    ...buildCoverageTable(sourceGlyphIds),
  ];
  return [...uint16(1), ...uint16(0), ...uint16(1), ...uint16(8), ...subtable];
}

function buildMiddleCharacterNarrowingLookup(allGlyphIds, wideGlyphIds, narrowingLookupIndex) {
  const backtrackCoverage = buildCoverageTable(allGlyphIds);
  const inputCoverage = buildCoverageTable(wideGlyphIds);
  const lookaheadCoverage = buildCoverageTable(allGlyphIds);
  const headerLength = 20;
  const subtable = [
    ...uint16(3),
    ...uint16(1), ...uint16(headerLength),
    ...uint16(1), ...uint16(headerLength + backtrackCoverage.length),
    ...uint16(1), ...uint16(headerLength + backtrackCoverage.length + inputCoverage.length),
    ...uint16(1), ...uint16(0), ...uint16(narrowingLookupIndex),
    ...backtrackCoverage, ...inputCoverage, ...lookaheadCoverage,
  ];
  return [...uint16(6), ...uint16(0), ...uint16(1), ...uint16(8), ...subtable];
}

function buildGlyphSubstitutionTable(narrowGlyphIdByCharacter, wideGlyphIdByCharacter) {
  const characters = [...narrowGlyphIdByCharacter.keys()];
  const narrowToWide = new Map(characters.map((character) => [narrowGlyphIdByCharacter.get(character), wideGlyphIdByCharacter.get(character)]));
  const wideToNarrow = new Map(characters.map((character) => [wideGlyphIdByCharacter.get(character), narrowGlyphIdByCharacter.get(character)]));
  const allGlyphIds = [...narrowToWide.keys(), ...wideToNarrow.keys()];
  const lookups = [
    buildSingleSubstitutionLookup(narrowToWide),
    buildMiddleCharacterNarrowingLookup(allGlyphIds, [...wideToNarrow.keys()], 2),
    buildSingleSubstitutionLookup(wideToNarrow),
  ];
  const lookupOffsets = [];
  let nextLookupOffset = 2 + lookups.length * 2;
  lookups.forEach((lookup) => {
    lookupOffsets.push(nextLookupOffset);
    nextLookupOffset += lookup.length;
  });
  const lookupList = [...uint16(lookups.length), ...lookupOffsets.flatMap(uint16), ...lookups.flat()];
  const featureList = [...uint16(1), ...tagBytes("calt"), ...uint16(8), ...uint16(0), ...uint16(2), ...uint16(0), ...uint16(1)];
  const scriptTable = [...uint16(4), ...uint16(0), ...uint16(0), ...uint16(0xffff), ...uint16(1), ...uint16(0)];
  const scriptList = [
    ...uint16(2),
    ...tagBytes("DFLT"), ...uint16(14),
    ...tagBytes("latn"), ...uint16(14 + scriptTable.length),
    ...scriptTable, ...scriptTable,
  ];
  const scriptListOffset = 10;
  const featureListOffset = scriptListOffset + scriptList.length;
  const lookupListOffset = featureListOffset + featureList.length;
  return [
    ...uint16(1), ...uint16(0), ...uint16(scriptListOffset), ...uint16(featureListOffset), ...uint16(lookupListOffset),
    ...scriptList, ...featureList, ...lookupList,
  ];
}

function buildNamingTable() {
  const familyName = [...LIGHTNING_INVOICE_SELECTION_FONT_FAMILY].flatMap((character) => uint16(character.charCodeAt(0)));
  const subfamilyName = [..."Regular"].flatMap((character) => uint16(character.charCodeAt(0)));
  const nameRecord = (nameId, length, offset) => [...uint16(3), ...uint16(1), ...uint16(0x409), ...uint16(nameId), ...uint16(length), ...uint16(offset)];
  const nameRecords = [
    ...nameRecord(1, familyName.length, 0),
    ...nameRecord(2, subfamilyName.length, familyName.length),
    ...nameRecord(4, familyName.length, 0),
    ...nameRecord(6, familyName.length, 0),
  ];
  return [...uint16(0), ...uint16(4), ...uint16(6 + 12 * 4), ...nameRecords, ...familyName, ...subfamilyName];
}

function assembleFontFile(tablesByTag) {
  const tags = Object.keys(tablesByTag).sort();
  const entrySelector = Math.floor(Math.log2(tags.length));
  const searchRange = 2 ** entrySelector * 16;
  const tableRecords = [];
  const tableBodies = [];
  let nextTableOffset = 12 + tags.length * 16;
  tags.forEach((tag) => {
    const table = tablesByTag[tag];
    tableRecords.push(...tagBytes(tag), ...uint32(calculateTableChecksum(table)), ...uint32(nextTableOffset), ...uint32(table.length));
    const paddedTable = padToFourBytes(table);
    tableBodies.push(...paddedTable);
    nextTableOffset += paddedTable.length;
  });
  return Uint8Array.from([
    ...uint32(0x00010000), ...uint16(tags.length), ...uint16(searchRange), ...uint16(entrySelector), ...uint16(tags.length * 16 - searchRange),
    ...tableRecords, ...tableBodies,
  ]);
}

export function calculateLightningInvoiceSelectionFontMetrics({
  characterCount,
  selectableWidth,
  selectableHeight,
  edgeCharacterWidth,
}) {
  const middleCharacterCount = edgeCharacterWidth > 0 ? Math.max(characterCount - 2, 1) : characterCount;
  const idealNarrowCharacterWidth = (selectableWidth - edgeCharacterWidth * 2) / middleCharacterCount;
  const narrowCharacterWidth = idealNarrowCharacterWidth >= NARROW_CHARACTER_WIDTH_STEP
    ? Math.floor(idealNarrowCharacterWidth / NARROW_CHARACTER_WIDTH_STEP) * NARROW_CHARACTER_WIDTH_STEP
    : 2 ** Math.floor(Math.log2(idealNarrowCharacterWidth));
  const fontSize = narrowCharacterWidth / NARROW_ADVANCE_IN_EM;
  const wideCharacterWidth = (selectableWidth - narrowCharacterWidth * middleCharacterCount) / 2;
  const largestExtentInEm = Math.max(selectableHeight, wideCharacterWidth) / fontSize;
  const unitsPerEm = Math.min(
    MAXIMUM_UNITS_PER_EM,
    Math.max(MINIMUM_UNITS_PER_EM, 2 ** Math.floor(Math.log2(MAXIMUM_GLYPH_COORDINATE / largestExtentInEm))),
  );
  const halfHeightInUnits = Math.round((selectableHeight / 2 / fontSize) * unitsPerEm);

  return {
    fontSize,
    unitsPerEm,
    narrowAdvance: unitsPerEm * NARROW_ADVANCE_IN_EM,
    wideAdvance: Math.round((wideCharacterWidth / fontSize) * unitsPerEm),
    ascent: halfHeightInUnits,
    descent: halfHeightInUnits,
  };
}

export function buildLightningInvoiceSelectionFont({
  unitsPerEm,
  narrowAdvance,
  wideAdvance,
  ascent,
  descent,
  widensEdgeCharacters,
}) {
  const characters = listSelectableCharacters();
  const narrowGlyphIdByCharacter = new Map(characters.map((character, index) => [character, 1 + index]));
  const wideGlyphIdByCharacter = new Map(characters.map((character, index) => [character, 1 + characters.length + index]));
  const glyphCount = 1 + characters.length * 2;
  const largestAdvance = Math.max(narrowAdvance, wideAdvance);
  const narrowGlyph = buildCurvedSelectionGlyph(narrowAdvance, ascent, descent);
  const wideGlyph = buildCurvedSelectionGlyph(wideAdvance, ascent, descent);
  const glyphs = [[], ...characters.map(() => narrowGlyph), ...characters.map(() => wideGlyph)];
  const glyphOffsets = [0];
  glyphs.forEach((glyph) => glyphOffsets.push(glyphOffsets[glyphOffsets.length - 1] + glyph.length));

  const glyphSubstitutionTables = widensEdgeCharacters
    ? { GSUB: buildGlyphSubstitutionTable(narrowGlyphIdByCharacter, wideGlyphIdByCharacter) }
    : {};

  return assembleFontFile({
    ...glyphSubstitutionTables,
    "OS/2": [
      ...uint16(1), ...int16(narrowAdvance), ...uint16(400), ...uint16(5), ...uint16(0),
      ...new Array(11).fill(0).flatMap(() => int16(0)),
      ...new Array(10).fill(0), ...new Array(4).fill(0).flatMap(() => uint32(0)), ...tagBytes("NONE"),
      ...uint16(0x40), ...uint16(0x30), ...uint16(0x7a), ...int16(ascent), ...int16(-descent), ...int16(0),
      ...uint16(ascent), ...uint16(descent), ...uint32(1), ...uint32(0),
    ],
    cmap: buildCharacterToGlyphTable(narrowGlyphIdByCharacter),
    glyf: glyphs.flat(),
    head: [
      ...uint32(0x00010000), ...uint32(0x00010000), ...uint32(0), ...uint32(0x5f0f3cf5), ...uint16(0), ...uint16(unitsPerEm),
      ...new Array(16).fill(0), ...int16(0), ...int16(-descent), ...int16(largestAdvance), ...int16(ascent),
      ...uint16(0), ...uint16(8), ...int16(2), ...int16(1), ...int16(0),
    ],
    hhea: [
      ...uint32(0x00010000), ...int16(ascent), ...int16(-descent), ...int16(0), ...uint16(largestAdvance),
      ...int16(0), ...int16(0), ...int16(largestAdvance), ...int16(1), ...int16(0), ...int16(0),
      ...new Array(4).fill(0).flatMap(() => int16(0)), ...int16(0), ...uint16(glyphCount),
    ],
    hmtx: [
      ...uint16(0), ...int16(0),
      ...characters.flatMap(() => [...uint16(narrowAdvance), ...int16(0)]),
      ...characters.flatMap(() => [...uint16(wideAdvance), ...int16(0)]),
    ],
    loca: glyphOffsets.flatMap(uint32),
    maxp: [
      ...uint32(0x00010000), ...uint16(glyphCount), ...uint16(4), ...uint16(1), ...uint16(0), ...uint16(0), ...uint16(2),
      ...new Array(8).fill(0).flatMap(() => uint16(0)),
    ],
    name: buildNamingTable(),
    post: [...uint32(0x00030000), ...uint32(0), ...int16(-100), ...int16(50), ...uint32(1), ...uint32(0), ...uint32(0), ...uint32(0), ...uint32(0)],
  });
}

export function encodeFontAsBase64(fontFile) {
  let binaryString = "";
  fontFile.forEach((byte) => {
    binaryString += String.fromCharCode(byte);
  });
  return btoa(binaryString);
}
