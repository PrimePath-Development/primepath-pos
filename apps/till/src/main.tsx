import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './index.css';
import { MemoryLog } from './memory-log.ts';
import { TillSession } from './session.ts';
import { saleWords } from './words.ts';

const container = document.getElementById('root');
if (!container) throw new Error('The page has no #root element.');
const root = createRoot(container);

// Till 001 and user "owner" are fixed until first-run setup (feature/first-run-setup).
// Sales are kept in memory until IndexedDB storage (feature/store).
void TillSession.open(new MemoryLog(), { tillNo: '001', userId: 'owner', words: saleWords }).then((session) => {
  root.render(
    <StrictMode>
      <App session={session} />
    </StrictMode>,
  );
});
