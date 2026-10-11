// server/scripts/generate500Cards.ts
import * as fs from 'fs';
import * as path from 'path';

export interface BingoCard {
  cardId: number;
  grid: number[][]; // 5x5 array
}

/**
 * Picks `count` random unique numbers from [min, max] using Fisher-Yates shuffle
 */
function getRandomSample(min: number, max: number, count: number): number[] {
  const pool: number[] = [];
  for (let i = min; i <= max; i++) {
    pool.push(i);
  }

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.slice(0, count);
}

export function generateSingleCard(cardId: number): BingoCard {
  const b = getRandomSample(1, 15, 5);
  const i = getRandomSample(16, 30, 5);
  const n = getRandomSample(31, 45, 4); // 4 numbers + 1 free space
  const g = getRandomSample(46, 60, 5);
  const o = getRandomSample(61, 75, 5);

  const grid: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));

  for (let row = 0; row < 5; row++) {
    grid[row][0] = b[row];
    grid[row][1] = i[row];

    // Center cell (row 2, col 2) is FREE (value 0)
    if (row < 2) {
      grid[row][2] = n[row];
    } else if (row === 2) {
      grid[row][2] = 0; // FREE space
    } else {
      grid[row][2] = n[row - 1];
    }

    grid[row][3] = g[row];
    grid[row][4] = o[row];
  }

  return { cardId, grid };
}

export function generateAllCards(total = 500): BingoCard[] {
  const cards: BingoCard[] = [];
  for (let id = 1; id <= total; id++) {
    cards.push(generateSingleCard(id));
  }
  return cards;
}

// Execution
const cards = generateAllCards(500);
const targetPath = path.resolve(process.cwd(), 'src/data/cards_seed.json');

fs.mkdirSync(path.dirname(targetPath), { recursive: true });
fs.writeFileSync(targetPath, JSON.stringify(cards, null, 2), 'utf-8');

console.log(`✅ Success: Generated ${cards.length} Bingo cards saved to: ${targetPath}`);