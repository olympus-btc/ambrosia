import { buildCharacterOutlinePath } from "../characterOutline";

const characterAppearance = { character: "o", width: 2, height: 2, fontSize: 12, color: "#172016" };

function mockCharacterCoverage(isCovered) {
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    scale: jest.fn(),
    fillText: jest.fn(),
    getImageData: (left, top, width, height) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (let row = 0; row < height; row += 1) {
        for (let column = 0; column < width; column += 1) {
          data[(row * width + column) * 4 + 3] = isCovered(column, row) ? 255 : 0;
        }
      }
      return { data };
    },
  });
}

function readOutlines(outlinePath) {
  return outlinePath.split("Z").filter(Boolean).map((outline) => (
    outline.slice(1).split("L").map((point) => point.split(" ").map(Number))
  ));
}

function measureBounds(points) {
  const columns = points.map(([column]) => column);
  const rows = points.map(([, row]) => row);
  return [Math.min(...columns), Math.min(...rows), Math.max(...columns), Math.max(...rows)];
}

describe("buildCharacterOutlinePath", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns an empty path when the character has no visible pixels", () => {
    mockCharacterCoverage(() => false);

    expect(buildCharacterOutlinePath(characterAppearance)).toBe("");
  });

  it("outlines a filled shape without repeating points along its straight sides", () => {
    mockCharacterCoverage((column, row) => column >= 4 && column < 12 && row >= 4 && row < 12);
    const outlines = readOutlines(buildCharacterOutlinePath(characterAppearance));

    expect(outlines).toHaveLength(1);
    expect(measureBounds(outlines[0])).toEqual([0.5, 0.5, 1.5, 1.5]);
    expect(outlines[0].length).toBeLessThanOrEqual(9);
  });

  it("outlines the hole inside a character separately", () => {
    mockCharacterCoverage((column, row) => (
      column >= 2 && column < 14 && row >= 2 && row < 14
      && !(column >= 6 && column < 10 && row >= 6 && row < 10)
    ));
    const outlines = readOutlines(buildCharacterOutlinePath(characterAppearance)).map(measureBounds);

    expect(outlines).toHaveLength(2);
    expect(outlines).toContainEqual([0.25, 0.25, 1.75, 1.75]);
    expect(outlines).toContainEqual([0.75, 0.75, 1.25, 1.25]);
  });

  it("closes the outline of a character that touches the canvas edge", () => {
    mockCharacterCoverage(() => true);
    const outlines = readOutlines(buildCharacterOutlinePath(characterAppearance));

    expect(outlines).toHaveLength(1);
    expect(measureBounds(outlines[0])).toEqual([0, 0, 2, 2]);
  });
});
