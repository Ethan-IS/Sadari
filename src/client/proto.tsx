/**
 * The prototype page: the real game screen, played against a stand-in server
 * that lives in this page. Not part of the Reddit build. Run `npm run proto`.
 */

import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { createLocalBackend } from './backend/local';
import { Proto } from './proto/Proto';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Proto backend={createLocalBackend()} />
    </StrictMode>
  );
}
