import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { httpBackend } from './backend/backend';
import { Splash } from './splash/Splash';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Splash
        backend={httpBackend}
        refreshKey={0}
        onPlay={(event) => requestExpandedMode(event, 'game')}
      />
    </StrictMode>
  );
}
