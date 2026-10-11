// server/tests/verifyCards.ts
import * as fs from 'fs';
import * as path from 'path';
import { BingoCard } from '../scripts/generate500Cards';

const sourceSeedPath = path.resolve(process.cwd(), 'src/data/cards_seed.json');
const compiledSeedPath = path.resolve(__dirname, '../src/data/cards_seed.json');
const seedPath = fs.existsSync(sourceSeedPath) ? sourceSeedPath : compiledSeedPath;

if (!fs.existsSync(seedPath)) {
  console.error('❌ cards_seed.json does not exist. Run "npm run generate:cards" first.');
  process.exit(1);
}

const rawData = fs.readFileSync(seedPath, 'utf-8');
const cards: BingoCard[] = JSON.parse(rawData);

console.log(`🔍 Verifying ${cards.length} cards...`);

if (cards.length !== 500) {
  console.error(`❌ Expected 500 cards, found ${cards.length}`);
  process.exit(1);
}

const ranges = [
  { col: 0, letter: 'B', min: 1, max: 15 },
  { col: 1, letter: 'I', min: 16, max: 30 },
  { col: 2, letter: 'N', min: 31, max: 45 },
  { col: 3, letter: 'G', min: 46, max: 60 },
  { col: 4, letter: 'O', min: 61, max: 75 },
];

for (const card of cards) {
  const seenNumbers = new Set<number>();

  // Check 5x5 grid dimensions
  if (card.grid.length !== 5) {
    throw new Error(`Card #${card.cardId} does not have 5 rows`);
  }

  // Check center cell is 0 (FREE)
  if (card.grid[2][2] !== 0) {
    throw new Error(`Card #${card.cardId} center cell is not FREE (0)`);
  }

  for (let r = 0; r < 5; r++) {
    if (card.grid[r].length !== 5) {
      throw new Error(`Card #${card.cardId}, Row ${r} does not have 5 columns`);
    }

    for (let c = 0; c < 5; c++) {
      const val = card.grid[r][c];

      if (r === 2 && c === 2) continue; // Skip FREE space

      const range = ranges[c];
      if (val < range.min || val > range.max) {
        throw new Error(`Card #${card.cardId} column ${range.letter} has invalid value: ${val}`);
      }

      if (seenNumbers.has(val)) {
        throw new Error(`Card #${card.cardId} has duplicate number: ${val}`);
      }
      seenNumbers.add(val);
    }
  }
}

console.log('✅ ALL 500 CARDS PASSED AUDIT!');
console.log(' - Valid dimensions (5x5)');
console.log(' - Exact standard column number ranges (B-I-N-G-O)');
console.log(' - Exact center FREE (0) spaces');
console.log(' - Zero duplicate numbers per card');
