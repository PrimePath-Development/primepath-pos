import { MemoryStore } from '../src/index.ts';
import { storeContract } from './contract.ts';

// One MemoryStore is one place: opening it again gives the same records.
storeContract('MemoryStore', () => {
  const store = new MemoryStore();
  return () => Promise.resolve(store);
});
