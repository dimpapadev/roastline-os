import { resetDbFile } from './connection.js';
import { seedAll, seedIfEmpty } from './seed.js';

const reset = process.argv.includes('--reset');
if (reset) {
  resetDbFile();
  seedAll();
  console.log('Database reset and seeded successfully.');
} else {
  const didSeed = seedIfEmpty();
  console.log(didSeed ? 'Database seeded successfully.' : 'Database already initialized.');
}
