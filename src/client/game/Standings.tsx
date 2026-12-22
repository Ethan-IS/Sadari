import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { standings } from '../../shared/ladder';
import type { GameState, Leaderboard } from '../../shared/protocol';
import type { Backend } from '../backend/backend';
import { AnimalPortrait } from './AnimalPortrait';
import { colorOf } from './colors';
import { ordinal, plural } from './text';

const BELLS_PER_DAY = 24;

export type StandingsProps = {
  state: GameState;
  backend: Backend;
  onClose: () => void;
};

type Table =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; table: Leaderboard };

type SectionProps = { title: string; note: string; children: ReactNode };

const Section = ({ title, note, children }: SectionProps) => (
  <section className="mt-4">
    <h3 className="text-[11px] font-semibold tracking-wide uppercase">
      {title}
    </h3>
    <p className="text-xs text-ink-soft">{note}</p>
    <div className="mt-1.5">{children}</div>
  </section>
);

type WeekProps = { table: Leaderboard; state: GameState };

const Week = ({ table, state }: WeekProps) => {
  const { me } = state;
  if (table.top.length === 0)
    return (
      <p className="text-sm text-ink-soft">
        Nobody has tied a rope yet this week.
      </p>
    );
  const row = 'flex items-baseline gap-2 border-b border-ink/10 py-1 text-sm';
  return (
    <>
      <ol>
        {table.top.map((entry, i) => {
          const mine = me.loggedIn && entry.name === me.name;
          return (
            <li
              key={entry.name}
              className={`${row} ${mine ? 'font-semibold text-seal' : ''}`}
            >
              <span className="w-5 text-right text-xs text-ink-soft tabular-nums">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate">{entry.name}</span>
              <span className="tabular-nums">
                {entry.stars} <span aria-hidden="true">★</span>
                <span className="sr-only">stars</span>
              </span>
            </li>
          );
        })}
      </ol>
      {table.me && table.me.rank > table.top.length && (
        <p className={`${row} font-semibold text-seal`}>
          <span className="w-5 text-right text-xs tabular-nums">
            {table.me.rank}
          </span>
          <span className="min-w-0 flex-1 truncate">{me.name}</span>
          <span className="tabular-nums">
            {table.me.stars} <span aria-hidden="true">★</span>
            <span className="sr-only">stars</span>
          </span>
        </p>
      )}
      {!table.me && (
        <p className="mt-1.5 text-xs text-ink-soft">
          {me.loggedIn
            ? 'Tie a rope to get on the table.'
            : 'Log in and tie a rope to get on the table.'}
        </p>
      )}
    </>
  );
};

/** A sheet over the game: today's race, yesterday's winner, the week's stars. */
export const Standings = ({ state, backend, onClose }: StandingsProps) => {
  const { animals, board, me, teamPoints } = state;
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [table, setTable] = useState<Table>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const sheet = dialog.current;
    if (sheet && !sheet.open) sheet.showModal();
  }, []);

  useEffect(() => {
    let live = true;
    void backend.leaderboard().then(
      (next) => {
        if (live) setTable({ status: 'ready', table: next });
      },
      () => {
        if (live) setTable({ status: 'failed' });
      }
    );
    return () => {
      live = false;
    };
  }, [backend, attempt, state.dayKey]);

  const ranks = standings(board, state.slotRanks);
  const race = animals
    .map((animal, line) => ({
      animal,
      line,
      points: teamPoints[line] ?? 0,
      rank: ranks[line] ?? board.lines,
    }))
    .sort((a, b) => b.points - a.points || a.rank - b.rank);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-[430px] overflow-hidden rounded-t-2xl bg-paper-light text-ink shadow-2xl backdrop:bg-ink/50"
      onClose={onClose}
      onClick={(event) => {
        // Only the backdrop is the dialog itself: everything inside is a child.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-center justify-between pt-2 pr-2 pl-4">
          <h2 id={titleId} className="font-display text-xl font-semibold">
            Standings
          </h2>
          <button
            className="min-h-11 px-3 text-sm font-semibold"
            onClick={() => dialog.current?.close()}
          >
            Close
          </button>
        </header>

        <div className="overflow-y-auto px-4 pb-5">
          <section>
            <h3 className="text-[11px] font-semibold tracking-wide uppercase">
              Today · bell {state.bellsRung} of {BELLS_PER_DAY}
            </h3>
            <p className="text-xs text-ink-soft">
              At each bell the animals standing 1st, 2nd and 3rd score 3, 2 and
              1. Most points at the last bell takes the day.
            </p>
            <ol className="mt-1.5">
              {race.map((entry) => (
                <li
                  key={entry.animal.id}
                  className="flex items-center gap-2 border-b border-ink/10 py-1 text-sm"
                >
                  <AnimalPortrait animal={entry.animal} size={19} />
                  <span
                    className="font-semibold"
                    style={{ color: colorOf(entry.line) }}
                  >
                    {entry.animal.name}
                  </span>
                  {me.loggedIn && entry.line === me.line && (
                    <span className="text-[10px] font-extrabold tracking-wider text-ink-soft">
                      YOU
                    </span>
                  )}
                  <span className="flex-1 text-right text-xs text-ink-soft">
                    now {ordinal(entry.rank)}
                  </span>
                  <span className="w-14 text-right font-semibold tabular-nums">
                    {plural(entry.points, 'pt', 'pts')}
                  </span>
                </li>
              ))}
            </ol>
            {state.yesterday && (
              <p className="mt-2 text-sm">
                Day {state.yesterday.dayNumber} went to{' '}
                <b>
                  <AnimalPortrait animal={state.yesterday.winner} size={18} />{' '}
                  {state.yesterday.winner.name}
                </b>{' '}
                with {plural(state.yesterday.points, 'point', 'points')}.
              </p>
            )}
          </section>

          <Section
            title="Stars this week"
            note={
              me.streak >= 2
                ? `Up to three a day for finding the best rope. You are on ${me.streak} days in a row.`
                : 'Up to three a day for finding the best rope. Starts over on Monday (UTC).'
            }
          >
            {table.status === 'ready' ? (
              <Week table={table.table} state={state} />
            ) : table.status === 'failed' ? (
              <p className="text-sm">
                Couldn’t load the table.{' '}
                <button
                  className="font-semibold text-seal underline"
                  onClick={() => {
                    setTable({ status: 'loading' });
                    setAttempt((n) => n + 1);
                  }}
                >
                  Try again
                </button>
              </p>
            ) : (
              <p className="text-sm text-ink-soft">Counting stars…</p>
            )}
          </Section>
        </div>
      </div>
    </dialog>
  );
};
