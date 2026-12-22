import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';

import type { Animal } from '../../shared/daily';
import { BELL_POINTS } from '../../shared/judge';
import {
  GOBLIN,
  lastSeq,
  nextToSnap,
  parFor,
  standings,
  type Slot,
} from '../../shared/ladder';
import type { Bell, GameState, MoveResult } from '../../shared/protocol';
import {
  boardChange,
  goalFor,
  isCurrentPick,
  isOlderSnapshot,
  latestPlayer,
  pickOn,
  sameRider,
  type BoardChange,
  type Pick,
} from '../../shared/round';
import type { Backend } from '../backend/backend';
import { AnimalPortrait } from './AnimalPortrait';
import { Countdown } from './Countdown';
import { colorOf } from './colors';
import { GAME_ROW_HEIGHT } from './geometry';
import { useAfter } from './hooks';
import { Ladder, type Watch } from './Ladder';
import { Standings } from './Standings';
import { describeLadder, ordinal, plural, shareText } from './text';

export type GameProps = {
  backend: Backend;
  /** Change this to make the screen ask the server again. */
  refreshKey: number;
  /** How often to ask again unprompted, to pick up other people's ropes. `null`: never. */
  pollMs: number | null;
  /** Prototype only: ring the spots that reach the best place. */
  revealBest: boolean;
  /** Prototype only: dot in the player's walk as it will be once the frayed rope snaps. */
  showAfterSnap: boolean;
  /** Opens the log-in prompt for someone who is logged out. `null`: there is none to open. */
  login: (() => void) | null;
};

const headline = (name: string, move: MoveResult): string => {
  if (move.rankAfter < move.rankBefore)
    return `${name} climbs to ${ordinal(move.rankAfter)}`;
  if (move.rankAfter > move.rankBefore)
    return `${name} slips to ${ordinal(move.rankAfter)}`;
  return `${name} holds ${ordinal(move.rankAfter)}`;
};

const verdict = (move: MoveResult): string => {
  const spots = `${plural(move.bestCount, 'spot', 'spots')} of ${move.legalCount}`;
  if (move.stars < 3)
    return `${ordinal(move.best)} was there to take, from ${spots}.`;
  if (move.best > move.rankBefore) {
    return `Every rope cost a place today. You lost the least: ${spots} did.`;
  }
  if (move.best === move.rankBefore) {
    return move.best === 1
      ? `Already in 1st, and you kept it there. ${spots} did.`
      : `No rope could lift you today. You kept your place: ${spots} did.`;
  }
  return `The best rope on the ladder. ${spots} reached it.`;
};

type StarsProps = { count: number };

const Stars = ({ count }: StarsProps) => (
  <span
    className="pop text-2xl leading-none text-seal"
    role="img"
    aria-label={`${count} of 3 stars`}
  >
    {'★'.repeat(count)}
    <span className="opacity-25">{'★'.repeat(3 - count)}</span>
  </span>
);

type ResultProps = {
  move: MoveResult;
  animal: Animal;
  animals: readonly Animal[];
  streak: number;
  /** The line to copy, for the comments. */
  share: string | null;
  nextBellPoints: number;
  dayEndsAt: number;
  cardRef: Ref<HTMLDivElement>;
};

type Copy = 'idle' | 'copied' | 'failed';

const Result = ({
  move,
  animal,
  animals,
  streak,
  share,
  nextBellPoints,
  dayEndsAt,
  cardRef,
}: ResultProps) => {
  const [copy, setCopy] = useState<Copy>('idle');
  const shift = move.otherShift;
  const rival = shift ? animals[shift.line] : undefined;

  useEffect(() => {
    if (copy !== 'copied') return;
    const timer = setTimeout(() => setCopy('idle'), 2500);
    return () => clearTimeout(timer);
  }, [copy]);

  const copyResult = async (): Promise<void> => {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  };

  return (
    <div
      ref={cardRef}
      tabIndex={-1}
      role="region"
      aria-label="Your rope result"
      className="rounded-xl border border-ink/20 bg-paper-light px-3 py-2 focus:outline-seal"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-lg leading-tight font-semibold">
          {animal.name}{' '}
          <span className="whitespace-nowrap">
            {move.rankAfter === move.rankBefore
              ? `holds ${ordinal(move.rankAfter)}`
              : `${ordinal(move.rankBefore)} → ${ordinal(move.rankAfter)}`}
          </span>
        </p>
        <Stars count={move.stars} />
      </div>
      <p className="mt-1 text-xs">{verdict(move)}</p>
      {shift && rival && (
        <p className="mt-0.5 text-xs text-ink-soft">
          Also moved <b className="text-ink">{rival.name}</b>{' '}
          {ordinal(shift.before)} → {ordinal(shift.after)}.
        </p>
      )}
      <p className="mt-1 text-xs text-ink-soft">
        {nextBellPoints > 0
          ? `Next bell · +${nextBellPoints} team points if ${animal.name} holds.`
          : `Next bell · ${animal.name} is outside the scoring places.`}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="text-[11px] text-ink-soft">
          {streak >= 2 ? `${streak} days in a row. ` : ''}
          New ladder in <Countdown at={dayEndsAt} />.
        </p>
        {share && (
          <button
            className="min-h-10 shrink-0 text-xs font-semibold underline underline-offset-2"
            onClick={() => void copyResult()}
          >
            <span aria-live="polite">
              {copy === 'copied' ? 'Copied' : 'Copy for comments'}
            </span>
          </button>
        )}
      </div>
      {copy === 'failed' && share && (
        <label className="mt-2 block text-xs">
          Select your result to copy it.
          <textarea
            readOnly
            rows={2}
            value={share}
            className="mt-1 block w-full rounded-md bg-paper px-2 py-1"
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </div>
  );
};

type BellToastProps = { bell: Bell; animals: readonly Animal[] };

const BellToast = ({ bell, animals }: BellToastProps) => {
  const paid = animals
    .map((animal, line) => ({ animal, points: bell.points[line] ?? 0 }))
    .filter((entry) => entry.points > 0)
    .sort((a, b) => b.points - a.points);
  return (
    <p
      className="pop pointer-events-none absolute inset-x-3 bottom-2 mx-auto w-fit rounded-xl bg-ink px-3 py-2 text-center text-sm text-paper shadow-lg"
      role="status"
    >
      <span aria-hidden="true">🔔 </span>
      Bell {bell.hour}:
      {paid.map(({ animal, points }) => (
        <span key={animal.id} className="ml-2 inline-flex items-center gap-0.5">
          <AnimalPortrait animal={animal} size={18} />
          <span className="sr-only">{animal.name}</span>+{points}
        </span>
      ))}
    </p>
  );
};

const activityText = (activity: BoardChange, name: string): string => {
  if (activity.actor === GOBLIN) return 'The goblin tied a rope';
  if (activity.actor === name) return 'You tied a rope';
  if (activity.actor) return `u/${activity.actor} tied a rope`;
  return `${plural(activity.count, 'new rope', 'new ropes')}`;
};

export const Game = ({
  backend,
  refreshKey,
  pollMs,
  revealBest,
  showAfterSnap,
  login,
}: GameProps) => {
  const [state, setState] = useState<GameState | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pick, setPick] = useState<Pick | null>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [gone, setGone] = useState<Slot | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  const [bell, setBell] = useState<Bell | null>(null);
  const [activity, setActivity] = useState<BoardChange | null>(null);
  const [comparing, setComparing] = useState(false);
  const [standingsOpen, setStandingsOpen] = useState(false);
  const seen = useRef<GameState | null>(null);
  const runs = useRef(0);
  /** Counts answers to our own moves. A load that started before one is out of date. */
  const writes = useRef(0);
  /** For keyboard players: the confirm button, and the spot they came to it from. */
  const confirm = useRef<HTMLButtonElement>(null);
  const cameFrom = useRef<Element | null>(null);
  const jump = useRef(false);
  const resultCard = useRef<HTMLDivElement>(null);
  const focusResult = useRef(false);

  const observe = useCallback((next: GameState, ownMove = false): GameState => {
    const before = seen.current;
    setFailed(false);
    if (before && isOlderSnapshot(before, next)) return before;

    seen.current = next;
    setState(next);
    if (!before || !sameRider(before, next)) {
      runs.current += 1;
      cameFrom.current = null;
      jump.current = false;
      focusResult.current = false;
      setPick(null);
      setNote(null);
      setComparing(false);
      setRevealing(false);
      setGone(null);
      setFresh(null);
      setBell(null);
      setActivity(null);
      setWatch(
        next.me.move ? null : { line: next.me.line, runKey: runs.current }
      );
      return next;
    }

    const change = boardChange(before, next);
    if (change) {
      setFresh(lastSeq(next.board));
      setActivity(ownMove ? null : change);
      setNote(null);
    }
    if (next.me.move) setPick(null);
    if (next.bellsRung > before.bellsRung) setBell(next.lastBell);
    return next;
  }, []);

  useEffect(() => {
    let live = true;
    const startedAt = writes.current;
    void backend.load().then(
      (next) => {
        if (!live || writes.current !== startedAt) return;
        observe(next);
      },
      () => {
        if (live) setFailed(true);
      }
    );
    return () => {
      live = false;
    };
  }, [backend, refreshKey, attempt, observe]);

  useEffect(() => {
    if (pollMs === null) return;
    const refreshVisible = (): void => {
      if (document.visibilityState === 'visible') setAttempt((n) => n + 1);
    };
    const timer = setInterval(refreshVisible, pollMs);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [pollMs]);

  // The bell has rung: fetch what it paid, rather than sit at 00:00 until the next poll.
  useAfter(state?.nextBellAt ?? null, () => setAttempt((n) => n + 1));

  // A spot picked from the keyboard: go straight to the button that ties it,
  // instead of making the player tab past every other spot to reach it.
  useEffect(() => {
    if (!pick || !jump.current) return;
    jump.current = false;
    confirm.current?.focus();
  }, [pick]);

  useEffect(() => {
    if (!state?.me.move || revealing || !focusResult.current) return;
    focusResult.current = false;
    resultCard.current?.focus({ preventScroll: true });
  }, [state?.me.move, revealing]);

  useEffect(() => {
    if (!bell) return;
    const timer = setTimeout(() => setBell(null), 6000);
    return () => clearTimeout(timer);
  }, [bell]);

  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(null), 900);
    return () => clearTimeout(timer);
  }, [gone]);

  const round = useMemo(() => {
    if (!state) return null;
    const { board, slotRanks, me } = state;
    return {
      ranks: standings(board, slotRanks),
      par:
        me.loggedIn && !me.move ? parFor(board, slotRanks, me.line) : undefined,
      latest: latestPlayer(state),
    };
  }, [state]);

  if (!state || !round) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-paper px-6 text-center text-ink">
        {failed ? (
          <>
            <p>Couldn’t reach the ladder.</p>
            <button
              className="min-h-11 rounded-full bg-seal px-6 font-semibold text-paper"
              onClick={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </button>
          </>
        ) : (
          <p className="text-ink-soft">Unrolling today’s ladder…</p>
        )}
      </div>
    );
  }

  const { me, animals, board } = state;
  const animal = animals[me.line];
  if (!animal) return null;

  const myRank = round.ranks[me.line] ?? board.lines;
  const canPlace = me.loggedIn && !me.move && !busy && round.par !== undefined;
  const choice = pick && isCurrentPick(pick, state) ? pick : null;
  const needsChoice = pick !== null && choice === null && !me.move;
  const goal = goalFor(myRank, round.par?.best);
  const compareRank = myRank === 1 ? 2 : 1;
  const compareLine = round.ranks.indexOf(compareRank);
  const compareVisible = comparing && !me.move && compareLine >= 0;
  const hints = revealBest && canPlace ? (round.par?.slots ?? []) : [];
  const objective = {
    climb: 'Move up',
    hold: `Hold ${ordinal(myRank)}`,
    'limit-loss': 'Finish as high as you can',
    closed: 'Waiting for an open spot',
  }[goal];
  const selectionNote =
    note ?? (needsChoice ? 'The ladder changed. Choose a dot again.' : null);

  const walk = (line: number): void => {
    runs.current += 1;
    setWatch({ line, runKey: runs.current });
  };

  const tie = async (): Promise<void> => {
    if (!choice || !canPlace) return;
    setBusy(true);
    try {
      const answer = await backend.place(choice);
      writes.current += 1;
      const next = observe(answer.state, answer.status === 'ok');
      if (answer.status === 'ok') {
        setPick(null);
        setNote(null);
        if (next.dayKey === choice.dayKey && next.me.move) {
          focusResult.current = cameFrom.current !== null;
          setGone(next.me.move.snapped);
          setRevealing(true);
          walk(next.me.line);
        }
      } else if (answer.status === 'stale') {
        setPick(null);
        setNote(
          next.dayKey === choice.dayKey
            ? 'The ladder changed. Choose a dot again.'
            : 'A new ladder is up. Choose a dot on today’s board.'
        );
      } else if (answer.status === 'illegal') {
        setPick(null);
        setNote('That spot just closed. Pick another.');
      } else if (answer.status === 'loggedOut') {
        setPick(null);
        setNote('Log in to tie a rope.');
      } else {
        setPick(null);
      }
    } catch {
      // The answer was lost, so the rope may or may not be tied. Ask the
      // ladder: if it is, the result shows; if not, the spot is still picked.
      setNote(
        'Couldn’t reach the ladder. If your rope isn’t on it, try again.'
      );
      setAttempt((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const cancelPick = (): void => {
    setPick(null);
    setNote(null);
    const from = cameFrom.current;
    cameFrom.current = null;
    if (from instanceof SVGElement && from.isConnected) from.focus();
  };

  return (
    <div className="mx-auto grid h-full max-w-[460px] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-paper text-ink wide:max-w-[60rem] wide:grid-cols-[minmax(0,1fr)_21rem] wide:grid-rows-[auto_minmax(0,1fr)]">
      <header className="px-4 pt-1 pb-2 wide:col-start-2 wide:row-start-1 wide:pt-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-2xl leading-none font-semibold tracking-tight">
            Sadari
          </h1>
          <p className="text-center text-[11px] leading-snug text-ink-soft">
            Day {state.dayNumber} · Bell in <Countdown at={state.nextBellAt} />
          </p>
          <button
            className="flex min-h-11 shrink-0 items-center"
            aria-haspopup="dialog"
            onClick={() => setStandingsOpen(true)}
          >
            <span className="rounded-full border border-ink/55 px-3 py-1 text-xs font-semibold">
              Standings
            </span>
          </button>
        </div>

        {me.loggedIn ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-full border"
                style={{ borderColor: colorOf(me.line) }}
              >
                <AnimalPortrait animal={animal} size={30} />
              </span>
              <div className="min-w-0">
                <p className="leading-tight">
                  <b style={{ color: colorOf(me.line) }}>{animal.name}</b>
                  <span className="ml-1.5 text-ink-soft">
                    · {ordinal(myRank)} now
                  </span>
                </p>
                {!me.move && (
                  <p className="text-xs leading-tight text-ink-soft">
                    <b className="text-ink">{objective}</b>
                    {goal !== 'closed' && ' · Tap a dot'}
                  </p>
                )}
              </div>
            </div>
            {!me.move && compareLine >= 0 && (
              <button
                aria-pressed={compareVisible}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-trace/45 px-2 text-xs font-semibold text-trace aria-pressed:border-trace aria-pressed:bg-paper-light"
                onClick={() => setComparing((on) => !on)}
              >
                <span
                  aria-hidden="true"
                  className="w-3 border-t-2 border-dashed"
                />
                Trace {ordinal(compareRank)}
              </button>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm">Tap any animal to watch it walk.</p>
        )}

        {activity ? (
          <p
            className="mt-1 border-l-2 border-seal/60 pl-2 text-xs break-words text-ink-soft"
            role="status"
          >
            {activityText(activity, me.name)}
            {activity.rank && (
              <span className="font-semibold text-ink">
                {' '}
                · {animal.name} {ordinal(activity.rank.before)} →{' '}
                {ordinal(activity.rank.after)}
              </span>
            )}
          </p>
        ) : (
          round.latest && (
            <p className="mt-1 text-xs text-ink-soft">
              Latest rope ·{' '}
              {round.latest === me.name ? 'you' : `u/${round.latest}`}
            </p>
          )
        )}
      </header>

      <main className="relative min-h-0 wide:col-start-1 wide:row-span-2 wide:row-start-1">
        <p className="sr-only">{describeLadder(state)}</p>
        <div className="h-full overflow-y-auto overscroll-contain px-1">
          <div
            className={
              compareVisible || me.move || !me.loggedIn
                ? 'h-full'
                : 'h-full min-h-[400px]'
            }
          >
            <Ladder
              state={state}
              rowHeight={GAME_ROW_HEIGHT}
              pick={choice}
              canPlace={canPlace}
              watch={watch}
              compareLine={compareVisible ? compareLine : undefined}
              hints={hints}
              afterSnap={showAfterSnap && canPlace}
              gone={gone}
              fresh={fresh}
              onPick={(slot, byKeyboard) => {
                setPick(pickOn(slot, state));
                setNote(null);
                cameFrom.current = byKeyboard ? document.activeElement : null;
                jump.current = byKeyboard;
              }}
              onBlocked={() => {
                setPick(null);
                setNote('Ropes can’t share a knot. Pick a spot with a dot.');
              }}
              onWatch={walk}
              onRunEnd={() => setRevealing(false)}
            />
          </div>
        </div>
        {bell && <BellToast bell={bell} animals={animals} />}
      </main>

      <footer className="min-w-0 border-t border-ink/10 px-4 py-2 wide:col-start-2 wide:row-start-2 wide:overflow-y-auto wide:pt-3">
        {me.move && !revealing ? (
          <Result
            move={me.move}
            animal={animal}
            animals={animals}
            streak={me.streak}
            share={shareText(state)}
            nextBellPoints={BELL_POINTS[myRank - 1] ?? 0}
            dayEndsAt={state.dayEndsAt}
            cardRef={resultCard}
          />
        ) : me.move ? (
          <p className="py-2 text-center text-sm text-ink-soft" role="status">
            {animal.name} walks the new ladder…
          </p>
        ) : !me.loggedIn ? (
          <div className="text-center text-sm wide:text-left">
            <p>Log in to get your animal and tie one rope today.</p>
            {login && (
              <button
                className="mt-2 min-h-12 rounded-full bg-seal px-6 text-base font-semibold text-paper"
                onClick={login}
              >
                Log in to play
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            {selectionNote ? (
              <p className="text-xs leading-snug text-seal" role="status">
                {selectionNote}
              </p>
            ) : (
              <p className="text-xs leading-snug text-ink-soft">
                {choice
                  ? `Row ${choice.row + 1} · lines ${choice.col + 1}–${choice.col + 2} · no undo`
                  : nextToSnap(board)
                    ? 'One rope today. The oldest will snap.'
                    : 'One rope today. Animals cross each rope they meet.'}
              </p>
            )}
            <div className="flex gap-1.5">
              {choice && (
                <button
                  className="min-h-11 px-1.5 text-sm font-semibold underline underline-offset-2"
                  onClick={cancelPick}
                  disabled={busy}
                >
                  Cancel
                </button>
              )}
              <button
                className="min-h-11 rounded-full bg-seal px-3 text-sm font-semibold whitespace-nowrap text-paper-light disabled:bg-ink/10 disabled:text-ink-soft"
                ref={confirm}
                onClick={() => void tie()}
                disabled={!choice || !canPlace}
              >
                {busy ? 'Tying…' : 'Tie the rope'}
              </button>
            </div>
          </div>
        )}
      </footer>

      {/* Read out once the walk is over. The card is on screen for everyone else. */}
      <p className="sr-only" role="status">
        {me.move && !revealing
          ? `${headline(animal.name, me.move)}. ${me.move.stars} of 3 stars. ${verdict(me.move)}`
          : ''}
      </p>

      {standingsOpen && (
        <Standings
          state={state}
          backend={backend}
          onClose={() => setStandingsOpen(false)}
        />
      )}
    </div>
  );
};
