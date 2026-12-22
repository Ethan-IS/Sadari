import './index.css';

import { showLoginPrompt } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { httpBackend } from './backend/backend';
import { Game } from './game/Game';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Game
        backend={httpBackend}
        refreshKey={0}
        pollMs={20_000}
        revealBest={false}
        showAfterSnap={false}
        login={showLoginPrompt}
      />
    </StrictMode>
  );
}
