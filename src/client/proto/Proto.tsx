import { useState } from 'react';

import type { LocalBackend } from '../backend/local';
import { Game } from '../game/Game';
import { Splash } from '../splash/Splash';

export type ProtoProps = { backend: LocalBackend };

/** The game screen with a strip of controls for whoever is running a playtest. */
export const Proto = ({ backend }: ProtoProps) => {
  const [refreshKey, setRefreshKey] = useState(0);
  const [revealBest, setRevealBest] = useState(false);
  const [showAfterSnap, setShowAfterSnap] = useState(false);
  const [feedCard, setFeedCard] = useState(false);
  const [loggedOut, setLoggedOut] = useState(false);
  const [offline, setOffline] = useState(false);

  const then = (change: () => void) => (): void => {
    change();
    setRefreshKey((key) => key + 1);
  };

  const button =
    'rounded-full border border-paper/40 px-2.5 py-1 whitespace-nowrap aria-pressed:bg-paper aria-pressed:text-ink';

  return (
    <div className="flex h-full flex-col bg-ink">
      <nav
        className="flex shrink-0 items-center gap-1.5 overflow-x-auto px-2 py-1.5 text-[11px] text-paper"
        aria-label="Prototype controls"
      >
        <b className="mr-1 tracking-widest uppercase opacity-70">Proto</b>
        <button className={button} onClick={then(backend.passHour)}>
          +1 hour
        </button>
        <button className={button} onClick={then(backend.nextPlayer)}>
          Next player
        </button>
        <button className={button} onClick={then(backend.newDay)}>
          New day
        </button>
        <button
          className={button}
          aria-pressed={revealBest}
          onClick={() => setRevealBest((on) => !on)}
        >
          Best spots
        </button>
        <button
          className={button}
          aria-pressed={showAfterSnap}
          onClick={() => setShowAfterSnap((on) => !on)}
        >
          After-snap path
        </button>
        <button
          className={button}
          aria-pressed={loggedOut}
          onClick={then(() => {
            backend.setLoggedOut(!loggedOut);
            setLoggedOut(!loggedOut);
          })}
        >
          Logged out
        </button>
        <button className={button} onClick={backend.rivalTies}>
          Rival ties
        </button>
        <button className={button} onClick={backend.tieElsewhere}>
          Tied elsewhere
        </button>
        <button
          className={button}
          aria-pressed={offline}
          onClick={() => {
            backend.setOffline(!offline);
            setOffline(!offline);
          }}
        >
          Offline
        </button>
        <button
          className={button}
          aria-pressed={feedCard}
          onClick={() => setFeedCard((on) => !on)}
        >
          Feed card
        </button>
      </nav>
      {feedCard ? (
        // The card as Reddit shows it in the feed: 512 px tall, as wide as the post.
        <div className="mx-auto h-[512px] w-full max-w-[720px] shrink-0 overflow-hidden rounded-xl">
          <Splash
            backend={backend}
            refreshKey={refreshKey}
            onPlay={() => setFeedCard(false)}
          />
        </div>
      ) : (
        <div className="min-h-0 w-full flex-1 bg-paper">
          <Game
            backend={backend}
            refreshKey={refreshKey}
            pollMs={null}
            revealBest={revealBest}
            showAfterSnap={showAfterSnap}
            login={then(() => {
              backend.setLoggedOut(false);
              setLoggedOut(false);
            })}
          />
        </div>
      )}
    </div>
  );
};
