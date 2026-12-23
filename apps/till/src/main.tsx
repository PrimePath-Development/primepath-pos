import { IndexedDbStore } from '@pos/storage';
import './index.css';
import { start } from './start.tsx';

const container = document.getElementById('root');
if (!container) throw new Error('The page has no #root element.');

// Sales, products and customers are kept in this browser's IndexedDB, in the "pos" database.
void start(container, () => IndexedDbStore.open('pos'));
