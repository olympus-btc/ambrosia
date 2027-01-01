const OUTLINE_RESOLUTION_SCALE = 8;
const COVERAGE_THRESHOLD = 127.5;
const OUTLINE_TOLERANCE = 0.02;
const OUTLINE_DECIMALS = 2;

function drawCharacterCoverage({ character, width, height, fontSize, color }) {
  const bolt11CharacterCanvas = document.createElement("canvas");
  bolt11CharacterCanvas.width = Math.ceil(width * OUTLINE_RESOLUTION_SCALE);
  bolt11CharacterCanvas.height = height * OUTLINE_RESOLUTION_SCALE;

  const canvasContext = bolt11CharacterCanvas.getContext("2d");
  canvasContext.scale(OUTLINE_RESOLUTION_SCALE, OUTLINE_RESOLUTION_SCALE);
  canvasContext.font = `${fontSize}px monospace`;
  canvasContext.fillStyle = color;
  canvasContext.textBaseline = "middle";
  canvasContext.fillText(character, 0, height / 2);

  const { data: bolt11CharacterPixels } = canvasContext.getImageData(0, 0, bolt11CharacterCanvas.width, bolt11CharacterCanvas.height);
  return (column, row) => {
    const isInsideCanvas = column >= 0 && row >= 0 && column < bolt11CharacterCanvas.width && row < bolt11CharacterCanvas.height;
    return (isInsideCanvas ? bolt11CharacterPixels[(row * bolt11CharacterCanvas.width + column) * 4 + 3] : 0) - COVERAGE_THRESHOLD;
  };
}

function findCrossingPoint(readCoverage, [firstColumn, firstRow], [secondColumn, secondRow]) {
  const firstCoverage = readCoverage(firstColumn, firstRow);
  const crossingRatio = firstCoverage / (firstCoverage - readCoverage(secondColumn, secondRow));
  return [
    (firstColumn + (secondColumn - firstColumn) * crossingRatio + 0.5) / OUTLINE_RESOLUTION_SCALE,
    (firstRow + (secondRow - firstRow) * crossingRatio + 0.5) / OUTLINE_RESOLUTION_SCALE,
  ];
}

function collectBoundarySegments(readCoverage, columnCount, rowCount) {
  const segmentByStartEdge = new Map();
  for (let row = -1; row < rowCount; row += 1) {
    for (let column = -1; column < columnCount; column += 1) {
      const corners = [[column, row], [column + 1, row], [column + 1, row + 1], [column, row + 1]];
      const crossings = corners.flatMap((corner, cornerIndex) => {
        const nextCorner = corners[(cornerIndex + 1) % corners.length];
        const isCornerInside = readCoverage(...corner) > 0;
        if (isCornerInside === readCoverage(...nextCorner) > 0) return [];
        return [{
          edge: [corner, nextCorner].map((point) => point.join()).sort().join(" "),
          leavesCharacter: isCornerInside,
          point: findCrossingPoint(readCoverage, corner, nextCorner),
        }];
      });
      crossings.forEach((crossing, crossingIndex) => {
        if (!crossing.leavesCharacter) return;
        segmentByStartEdge.set(crossing.edge, {
          startPoint: crossing.point,
          endEdge: crossings[(crossingIndex + 1) % crossings.length].edge,
        });
      });
    }
  }
  return segmentByStartEdge;
}

function measureDistanceToLine([x, y], [startX, startY], [endX, endY]) {
  const lineLength = Math.hypot(endX - startX, endY - startY);
  if (lineLength === 0) return Math.hypot(x - startX, y - startY);
  return Math.abs((endX - startX) * (startY - y) - (startX - x) * (endY - startY)) / lineLength;
}

function simplifyOutline(points) {
  if (points.length < 3) return points;
  const startPoint = points[0];
  const endPoint = points[points.length - 1];
  let farthestIndex = 0;
  let farthestDistance = 0;
  points.forEach((point, pointIndex) => {
    const distance = measureDistanceToLine(point, startPoint, endPoint);
    if (distance > farthestDistance) {
      farthestDistance = distance;
      farthestIndex = pointIndex;
    }
  });
  if (farthestDistance <= OUTLINE_TOLERANCE) return [startPoint, endPoint];
  return [
    ...simplifyOutline(points.slice(0, farthestIndex + 1)).slice(0, -1),
    ...simplifyOutline(points.slice(farthestIndex)),
  ];
}

export function buildCharacterOutlinePath(characterAppearance) {
  const readCoverage = drawCharacterCoverage(characterAppearance);
  const segmentByStartEdge = collectBoundarySegments(
    readCoverage,
    Math.ceil(characterAppearance.width * OUTLINE_RESOLUTION_SCALE),
    characterAppearance.height * OUTLINE_RESOLUTION_SCALE,
  );
  let outlinePath = "";
  while (segmentByStartEdge.size > 0) {
    const points = [];
    let [edge] = segmentByStartEdge.keys();
    while (segmentByStartEdge.has(edge)) {
      const { startPoint, endEdge } = segmentByStartEdge.get(edge);
      points.push(startPoint);
      segmentByStartEdge.delete(edge);
      edge = endEdge;
    }
    const outlinePoints = simplifyOutline([...points, points[0]]).slice(0, -1);
    outlinePath += `M${outlinePoints.map((point) => point.map((coordinate) => Number(coordinate.toFixed(OUTLINE_DECIMALS))).join(" ")).join("L")}Z`;
  }
  return outlinePath;
}
