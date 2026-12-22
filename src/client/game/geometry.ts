/**
 * Where things sit in the ladder drawing. All numbers are in the drawing's
 * own units (the SVG viewBox), not screen pixels.
 */

import type { Path } from '../../shared/ladder';

export const VIEW_WIDTH = 360;

const FIRST_LINE_X = 30;
const LINE_GAP = 60;
/** Where the lines start, under the animals. */
export const TOP = 88;
/** Room under the lines for the places and the animals arriving at them. */
const FOOT = 60;

/** Row heights: roomy enough to tap in the game, tight for the card in the feed. */
export const GAME_ROW_HEIGHT = 26;
export const CARD_ROW_HEIGHT = 17;

export const lineX = (line: number): number => FIRST_LINE_X + line * LINE_GAP;
export const rowY = (row: number, rowHeight: number): number =>
  TOP + rowHeight / 2 + row * rowHeight;
export const bottomY = (rows: number, rowHeight: number): number =>
  TOP + rows * rowHeight;
export const viewHeight = (rows: number, rowHeight: number): number =>
  bottomY(rows, rowHeight) + FOOT;

export type Point = { x: number; y: number };

/** The corners of a walk: down each line, across each rung. */
export const pathPoints = (
  path: Path,
  rows: number,
  rowHeight: number
): Point[] => {
  const points: Point[] = [{ x: lineX(path.start), y: TOP }];
  for (const crossing of path.crossings) {
    const y = rowY(crossing.row, rowHeight);
    points.push({ x: lineX(crossing.from), y }, { x: lineX(crossing.to), y });
  }
  points.push({ x: lineX(path.end), y: bottomY(rows, rowHeight) });
  return points;
};

const segment = (a: Point, b: Point): number =>
  Math.hypot(b.x - a.x, b.y - a.y);

export const lengthOf = (points: readonly Point[]): number =>
  points.reduce((sum, point, i) => {
    const previous = points[i - 1];
    return previous ? sum + segment(previous, point) : sum;
  }, 0);

/** The point `distance` along the walk, clamped to its ends. */
export const pointAt = (points: readonly Point[], distance: number): Point => {
  let left = Math.max(0, distance);
  let at = points[0] ?? { x: 0, y: 0 };
  for (const point of points.slice(1)) {
    const span = segment(at, point);
    if (left <= span) {
      const t = span === 0 ? 0 : left / span;
      return { x: at.x + (point.x - at.x) * t, y: at.y + (point.y - at.y) * t };
    }
    left -= span;
    at = point;
  }
  return at;
};

export const toPolyline = (points: readonly Point[]): string =>
  points.map((point) => `${point.x},${point.y}`).join(' ');
