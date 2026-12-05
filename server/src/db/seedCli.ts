import { resetDbFile } from './connection.js';
import { seedAll, seedEmptyProductionStore, seedIfEmpty } from './seed.js';

const reset = process.argv.includes('--reset');
const empty = process.argv.includes('--empty');

if (empty) {
  resetDbFile();
  seedEmptyProductionStore();
  console.log('Clean empty production database initialized (Manager PIN: 9999).');
} else if (reset) {
  resetDbFile();
  seedAll();
  console.log('Database reset and seeded with Greek café demo data successfully.');
} else {
  const didSeed = seedIfEmpty();
  console.log(didSeed ? 'Database seeded successfully.' : 'Database already initialized.');
}
