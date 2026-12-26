/** Clean geometric shape snapping for freehand ink strokes (line, rectangle, oval). */

export type Point2D = [number, number];

export function snapFreehandStroke(points: Point2D[]): Point2D[] {
  if (points.length < 6) return points;
  const first = points[0];
  const last = points[points.length - 1];
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  let pathLen = 0;

  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (i > 0) {
      pathLen += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
    }
  }

  const endDist = Math.hypot(last[0] - first[0], last[1] - first[1]);
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);

  // Straight line detection
  if (pathLen > 12 && endDist / pathLen > 0.9) {
    return [first, last];
  }

  // Closed shape detection (rectangle or circle/oval)
  if (diag > 20 && endDist < diag * 0.25) {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rx = Math.max(1, w / 2);
    const ry = Math.max(1, h / 2);
    let ellipseErr = 0;
    for (const [x, y] of points) {
      const norm = Math.hypot((x - cx) / rx, (y - cy) / ry);
      ellipseErr += Math.abs(norm - 1);
    }
    ellipseErr /= points.length;
    if (ellipseErr < 0.14) {
      const ring: Point2D[] = [];
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        ring.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
      }
      return ring;
    }
    return [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
      [minX, minY]
    ];
  }

  return points;
}
