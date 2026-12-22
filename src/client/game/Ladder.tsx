import { useMemo, type KeyboardEvent } from 'react';

import {
  legalSlots,
  nextToSnap,
  slotKey,
  tracePath,
  type Slot,
} from '../../shared/ladder';
import type { GameState } from '../../shared/protocol';
import { AnimalPortrait } from './AnimalPortrait';
import {
  bottomY,
  lengthOf,
  lineX,
  pathPoints,
  pointAt,
  rowY,
  toPolyline,
  TOP,
  viewHeight,
  VIEW_WIDTH,
} from './geometry';
import { colorOf } from './colors';
import { useProgress } from './hooks';
import { ordinal } from './text';

const MEDALS: readonly string[] = ['#d6a419', '#b9bec6', '#c58a5a'];

/** Drawing units a walker covers each millisecond. */
const WALK_SPEED = 0.36;

/** Which animal is walking, and a number that changes to start the walk again. */
export type Watch = { line: number; runKey: number };

export type LadderProps = {
  state: GameState;
  /** How tall a row is drawn, in the drawing's own units. */
  rowHeight: number;
  /** The spot the player is thinking about. */
  pick: Slot | null;
  canPlace: boolean;
  watch: Watch | null;
  /** A second animal's route on the board as it stands right now. */
  compareLine?: number | undefined;
  /** Spots to ring. Prototype only. */
  hints: readonly Slot[];
  /** Dot in the player's walk as it will be once the frayed rope snaps. Prototype only. */
  afterSnap: boolean;
  /** A rope that just snapped, drawn falling away. */
  gone: Slot | null;
  /** The number of a rope that was just tied, drawn tightening. */
  fresh: number | null;
  /** `byKeyboard`: picked with Enter or Space rather than a tap. */
  onPick: (slot: Slot, byKeyboard: boolean) => void;
  onBlocked: () => void;
  onWatch: (line: number) => void;
  onRunEnd: () => void;
};

const onPress =
  (action: () => void) =>
  (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    action();
  };

type RopeTone = 'plain' | 'frayed' | 'mine' | 'pick' | 'gone';

type RopeProps = {
  slot: Slot;
  /** Where the rope's row sits in the drawing. */
  y: number;
  tone: RopeTone;
  color: string;
  fresh: boolean;
};

const Rope = ({ slot, y, tone, color, fresh }: RopeProps) => {
  const x1 = lineX(slot.col);
  const x2 = lineX(slot.col + 1);
  const mid = (x1 + x2) / 2;
  const stroke =
    tone === 'mine' || tone === 'pick' ? color : 'var(--color-rope)';
  const motion =
    tone === 'gone'
      ? 'rope-snap'
      : tone === 'pick'
        ? 'pick-pulse'
        : fresh
          ? 'rope-in'
          : undefined;
  return (
    <g className={motion} pointerEvents="none">
      {tone === 'frayed' && (
        <line
          x1={x1}
          x2={x2}
          y1={y}
          y2={y}
          stroke="var(--color-paper)"
          strokeWidth={7}
        />
      )}
      <line
        x1={x1}
        x2={x2}
        y1={y}
        y2={y}
        stroke={stroke}
        strokeWidth={tone === 'frayed' ? 3.5 : 5}
        strokeLinecap="round"
        strokeDasharray={
          tone === 'frayed' ? '5 4' : tone === 'pick' ? '8 5' : undefined
        }
      />
      {tone === 'frayed' && (
        <path
          d={`M${mid - 7} ${y - 1}l-3 -6M${mid + 1} ${y + 1}l4 6M${mid + 8} ${y - 1}l2 -6`}
          stroke={stroke}
          strokeWidth={1.4}
          strokeLinecap="round"
          fill="none"
        />
      )}
      <circle cx={x1} cy={y} r={tone === 'mine' ? 5 : 4} fill={stroke} />
      <circle cx={x2} cy={y} r={tone === 'mine' ? 5 : 4} fill={stroke} />
      {/* The player's own rope has ringed knots, so it is not told apart by colour alone. */}
      {tone === 'mine' && (
        <>
          <circle cx={x1} cy={y} r={2} fill="var(--color-paper)" />
          <circle cx={x2} cy={y} r={2} fill="var(--color-paper)" />
        </>
      )}
    </g>
  );
};

export const Ladder = ({
  state,
  rowHeight,
  pick,
  canPlace,
  watch,
  compareLine,
  hints,
  afterSnap,
  gone,
  fresh,
  onPick,
  onBlocked,
  onWatch,
  onRunEnd,
}: LadderProps) => {
  const { board, animals, slotRanks, me, teamPoints } = state;
  const bottom = bottomY(board.rows, rowHeight);
  const yOf = (row: number): number => rowY(row, rowHeight);
  const { lines, rows, ends, paths, open } = useMemo(() => {
    const lines = Array.from({ length: board.lines }, (_, line) => line);
    const traces = lines.map((line) => tracePath(board, line));
    return {
      lines,
      rows: Array.from({ length: board.rows }, (_, row) => row),
      ends: traces.map((path) => path.end),
      paths: traces.map((path) => pathPoints(path, board.rows, rowHeight)),
      open: new Set(legalSlots(board).map(slotKey)),
    };
  }, [board, rowHeight]);
  const fraying = nextToSnap(board);

  // Logged out, no animal is yours: -1 matches no line.
  const myLine = me.loggedIn ? me.line : -1;
  const mine = paths[myLine];
  const comparison = compareLine === undefined ? null : paths[compareLine];
  const onceSnapped =
    afterSnap && fraying && myLine >= 0
      ? pathPoints(
          tracePath({ ...board, rungs: board.rungs.slice(1) }, myLine),
          board.rows,
          rowHeight
        )
      : null;
  const watched = watch ? paths[watch.line] : null;
  const watchedLength = watched ? lengthOf(watched) : 0;
  const progress = useProgress(
    watch?.runKey ?? null,
    watchedLength / WALK_SPEED,
    onRunEnd
  );
  const eased = (1 - Math.cos(Math.PI * progress)) / 2;
  const walker =
    watched && progress < 1 ? pointAt(watched, watchedLength * eased) : null;

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${viewHeight(board.rows, rowHeight)}`}
      className="block h-full w-full touch-manipulation select-none"
      role="group"
      aria-label="Today's ladder"
    >
      {lines.map((line) => (
        <line
          key={line}
          x1={lineX(line)}
          x2={lineX(line)}
          y1={TOP}
          y2={bottom}
          stroke="var(--color-ink)"
          strokeWidth={3}
          strokeLinecap="round"
        />
      ))}

      {mine && (
        <polyline
          points={toPolyline(mine)}
          fill="none"
          stroke={colorOf(myLine)}
          strokeWidth={11}
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity={0.29}
          pointerEvents="none"
        />
      )}

      {board.rungs
        .filter((rung) => rung.seq !== fraying?.seq)
        .map((rung) => (
          <Rope
            key={rung.seq}
            slot={rung}
            y={yOf(rung.row)}
            tone={rung.by === me.name ? 'mine' : 'plain'}
            color={colorOf(myLine)}
            fresh={rung.seq === fresh}
          />
        ))}
      {gone && (
        <Rope
          key={`gone ${slotKey(gone)}`}
          slot={gone}
          y={yOf(gone.row)}
          tone="gone"
          color=""
          fresh={false}
        />
      )}

      {watched && watch && (
        <polyline
          points={toPolyline(watched)}
          fill="none"
          stroke={colorOf(watch.line)}
          strokeWidth={4.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={watchedLength}
          strokeDashoffset={watchedLength * (1 - eased)}
          pointerEvents="none"
        />
      )}

      {onceSnapped && (
        <polyline
          points={toPolyline(onceSnapped)}
          fill="none"
          stroke={colorOf(myLine)}
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray="1 7"
          pointerEvents="none"
        />
      )}

      {comparison && (
        <g
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray="6 6"
          pointerEvents="none"
          aria-hidden="true"
        >
          <polyline
            points={toPolyline(comparison)}
            stroke="var(--color-paper-light)"
            strokeWidth={7.5}
          />
          <polyline
            points={toPolyline(comparison)}
            stroke="var(--color-trace)"
            strokeWidth={4}
          />
        </g>
      )}

      {/* Drawn over the walk, so a rope about to snap is never hidden by a path. */}
      {fraying && (
        <Rope
          slot={fraying}
          y={yOf(fraying.row)}
          tone="frayed"
          color=""
          fresh={false}
        />
      )}

      {/* Before the spots, so Tab reaches the animals first, as the eye does. */}
      {lines.map((line) => {
        const animal = animals[line];
        if (!animal) return null;
        const isMine = line === myLine;
        const color = colorOf(line);
        const x = lineX(line);
        return (
          <g
            key={animal.id}
            className="seal cursor-pointer"
            role="button"
            tabIndex={0}
            aria-label={`Watch ${animal.name} walk down${isMine ? ' (your animal)' : ''}`}
            onClick={() => onWatch(line)}
            onKeyDown={onPress(() => onWatch(line))}
          >
            <rect
              x={x - 29}
              y={0}
              width={58}
              height={TOP - 4}
              fill="transparent"
            />
            {isMine && (
              <text
                x={x}
                y={9}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight={800}
                letterSpacing={0.8}
                fill={color}
              >
                YOU
              </text>
            )}
            <circle
              cx={x}
              cy={33}
              r={19}
              fill={isMine ? color : 'var(--color-paper)'}
              fillOpacity={isMine ? 0.16 : 1}
              stroke={color}
              strokeWidth={isMine ? 3.5 : 2}
            />
            <AnimalPortrait animal={animal} size={32} x={x - 16} y={17} />
            <text
              x={x}
              y={65}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={isMine ? 800 : 600}
              fill={color}
            >
              {animal.name}
            </text>
            <text
              x={x}
              y={77}
              textAnchor="middle"
              fontSize={9}
              fill="var(--color-ink-soft)"
            >
              {teamPoints[line] ?? 0} pts
            </text>
          </g>
        );
      })}

      {canPlace &&
        lines.slice(0, -1).flatMap((col) =>
          rows.map((row) => {
            const slot = { row, col };
            const legal = open.has(slotKey(slot));
            return (
              <g key={slotKey(slot)}>
                {legal && (
                  <circle
                    cx={(lineX(col) + lineX(col + 1)) / 2}
                    cy={yOf(row)}
                    r={3.6}
                    fill="var(--color-ink-soft)"
                    stroke="var(--color-paper-light)"
                    strokeWidth={1}
                  />
                )}
                <rect
                  x={lineX(col) + 1}
                  y={yOf(row) - rowHeight / 2}
                  width={58}
                  height={rowHeight}
                  rx={6}
                  fill="transparent"
                  className={legal ? 'slot cursor-pointer' : undefined}
                  onClick={() => (legal ? onPick(slot, false) : onBlocked())}
                  {...(legal
                    ? {
                        role: 'button',
                        tabIndex: 0,
                        'aria-pressed': pick?.row === row && pick.col === col,
                        'aria-label': `Tie a rope on row ${row + 1}, between line ${col + 1} and line ${col + 2}`,
                        onKeyDown: onPress(() => onPick(slot, true)),
                      }
                    : {})}
                />
              </g>
            );
          })
        )}

      {hints.map((slot) => (
        <circle
          key={slotKey(slot)}
          cx={(lineX(slot.col) + lineX(slot.col + 1)) / 2}
          cy={yOf(slot.row)}
          r={9}
          fill="none"
          stroke="var(--color-seal)"
          strokeWidth={1.5}
          strokeDasharray="3 3"
          pointerEvents="none"
        />
      ))}

      {pick && (
        <Rope
          slot={pick}
          y={yOf(pick.row)}
          tone="pick"
          color={colorOf(myLine)}
          fresh={false}
        />
      )}

      {lines.map((line) => {
        const rank = slotRanks[line] ?? board.lines;
        const medal = MEDALS[rank - 1];
        const arriving = ends.indexOf(line);
        const x = lineX(line);
        return (
          <g key={line} pointerEvents="none">
            <circle
              cx={x}
              cy={bottom + 17}
              r={13}
              fill={medal ?? 'var(--color-paper)'}
              stroke={
                arriving === compareLine
                  ? 'var(--color-trace)'
                  : 'var(--color-ink)'
              }
              strokeWidth={arriving === compareLine ? 3 : medal ? 2 : 1.2}
              strokeDasharray={arriving === compareLine ? '3 2' : undefined}
            />
            <text
              x={x}
              y={bottom + 17}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={10.5}
              fontWeight={800}
              fill="var(--color-ink)"
            >
              {ordinal(rank)}
            </text>
            {arriving === myLine && (
              <circle
                cx={x}
                cy={bottom + 44}
                r={12.5}
                fill={colorOf(myLine)}
                fillOpacity={0.16}
                stroke={colorOf(myLine)}
                strokeWidth={2}
              />
            )}
            <AnimalPortrait
              animal={animals[arriving]}
              size={22}
              x={x - 11}
              y={bottom + 33}
            />
          </g>
        );
      })}

      {walker && watch && (
        <g
          transform={`translate(${walker.x} ${walker.y})`}
          pointerEvents="none"
        >
          <circle
            r={13}
            fill="var(--color-paper)"
            stroke={colorOf(watch.line)}
            strokeWidth={2.5}
          />
          <AnimalPortrait
            animal={animals[watch.line]}
            size={22}
            x={-11}
            y={-11}
          />
        </g>
      )}
    </svg>
  );
};
