import { useEffect, useRef, useState } from 'react';

import { standings } from '../../shared/ladder';
import type { GameState } from '../../shared/protocol';
import type { Backend } from '../backend/backend';
import { AnimalPortrait } from '../game/AnimalPortrait';
import { Countdown } from '../game/Countdown';
import { colorOf } from '../game/colors';
import { CARD_ROW_HEIGHT } from '../game/geometry';
import { useAfter } from '../game/hooks';
import { Ladder, type Watch } from '../game/Ladder';
import { ordinal } from '../game/text';

/** How often the card asks again while it sits in the feed. */
const REFRESH_MS = 45_000;

export type SplashProps = {
  backend: Backend;
  /** Change this to make the card ask the server again. */
  refreshKey: number;
  /** Opens the full game. It gets the tap itself: Reddit only expands on a real one. */
  onPlay: (event: MouseEvent) => void;
};

type StatusProps = { state: GameState };

const Status = ({ state }: StatusProps) => {
  const { me, animals, board } = state;
  const animal = animals[me.line];
  if (!me.loggedIn || !animal) return <>One ladder. One rope a day each.</>;
  const rank = standings(board, state.slotRanks)[me.line] ?? board.lines;
  const mine = (
    <b style={{ color: colorOf(me.line) }}>
      <AnimalPortrait animal={animal} size={18} /> {animal.name}
    </b>
  );
  if (!me.move)
    return (
      <>
        You ride {mine}, heading for <b>{ordinal(rank)}</b>.
      </>
    );
  return (
    <>
      Rope tied: {mine} is now <b>{ordinal(rank)}</b>.
    </>
  );
};

const callToAction = (state: GameState | null): string => {
  if (!state?.me.loggedIn) return 'See today’s ladder';
  return state.me.move ? 'Back to the ladder' : 'Tie today’s rope';
};

const noop = (): void => undefined;

/**
 * The card in the feed: today's ladder as it stands, where your animal is
 * heading, and one button. Taps only, nothing scrolls, and the button works
 * before the ladder has arrived.
 */
export const Splash = ({ backend, refreshKey, onPlay }: SplashProps) => {
  const [state, setState] = useState<GameState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [watch, setWatch] = useState<Watch | null>(null);
  const shown = useRef<string | null>(null);
  const runs = useRef(0);

  useEffect(() => {
    let live = true;
    void backend.load().then(
      (next) => {
        if (!live) return;
        setFailed(false);
        setState(next);
        const ladder = `${next.dayKey} ${next.me.name}`;
        if (shown.current === ladder) return;
        // A ladder not seen yet: walk the player's animal down it once.
        shown.current = ladder;
        runs.current += 1;
        setWatch({ line: next.me.line, runKey: runs.current });
      },
      // The button still opens the game, which has its own way to try again.
      () => {
        if (live) setFailed(true);
      }
    );
    return () => {
      live = false;
    };
  }, [backend, refreshKey, attempt]);

  useEffect(() => {
    const again = (): void => {
      if (document.visibilityState === 'visible') setAttempt((n) => n + 1);
    };
    // The card gets focus back when the full game closes over it.
    window.addEventListener('focus', again);
    const timer = setInterval(again, REFRESH_MS);
    return () => {
      window.removeEventListener('focus', again);
      clearInterval(timer);
    };
  }, []);

  useAfter(state?.nextBellAt ?? null, () => setAttempt((n) => n + 1));

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] bg-paper text-ink sm:grid-cols-[3fr_2fr] sm:grid-rows-2">
      <div className="px-4 pt-2.5 sm:col-start-2 sm:row-start-1 sm:self-end sm:pt-0 sm:pr-6 sm:pl-2">
        <h1 className="hidden font-display text-4xl leading-none font-semibold tracking-tight sm:block">
          Sadari
        </h1>
        <div className="flex items-baseline justify-between gap-3 sm:mt-3 sm:block">
          <p className="text-sm sm:text-base" aria-live="polite">
            {state ? (
              <Status state={state} />
            ) : (
              'One ladder for the whole subreddit.'
            )}
          </p>
          {state && (
            <p className="shrink-0 text-[11px] text-ink-soft sm:mt-2 sm:text-xs">
              <span className="hidden sm:inline">
                Day {state.dayNumber} · Bell in{' '}
              </span>
              {/* Narrow cards have no room for the words. */}
              <span className="sm:hidden" aria-hidden="true">
                🔔{' '}
              </span>
              <span className="sr-only sm:hidden">Bell in </span>
              <Countdown at={state.nextBellAt} />
            </p>
          )}
        </div>
        <p className="mt-2 hidden text-xs text-ink-soft sm:block">
          Everyone here ties one rope a day. At each bell the top three animals
          score 3, 2 and 1.
        </p>
      </div>

      <div className="min-h-0 px-1 pt-1 sm:col-start-1 sm:row-span-2 sm:row-start-1 sm:py-3 sm:pl-3">
        {state ? (
          <Ladder
            state={state}
            rowHeight={CARD_ROW_HEIGHT}
            pick={null}
            canPlace={false}
            watch={watch}
            hints={[]}
            afterSnap={false}
            gone={null}
            fresh={null}
            onPick={noop}
            onBlocked={noop}
            onWatch={(line) => {
              runs.current += 1;
              setWatch({ line, runKey: runs.current });
            }}
            onRunEnd={noop}
          />
        ) : (
          <p className="flex h-full items-center justify-center px-6 text-center text-sm text-ink-soft">
            {failed
              ? 'The ladder would not unroll here. Open the game to try again.'
              : 'Unrolling today’s ladder…'}
          </p>
        )}
      </div>

      <div className="px-4 pt-1 pb-3 sm:col-start-2 sm:row-start-2 sm:self-start sm:pt-4 sm:pr-6 sm:pb-0 sm:pl-2">
        <button
          className="min-h-12 w-full rounded-full bg-seal px-6 text-base font-semibold text-paper sm:w-auto"
          onClick={(event) => onPlay(event.nativeEvent)}
        >
          {callToAction(state)}
        </button>
      </div>
    </div>
  );
};
