// client-player/src/components/GameView.tsx
import React from 'react';
import { Volume2 } from 'lucide-react';

interface GameViewProps {
  currentBall: number | null;
  drawnBalls: number[];
  mySelectedCardIds: number[];
  totalPool: number;
}

// Seeded PRNG ensuring identical card generation with the server
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getCardMatrix(cardId: number): number[][] {
  const rng = mulberry32(cardId * 100003 + 7919);
  const columns: number[][] = [];
  for (let c = 0; c < 5; c++) {
    const min = c * 15 + 1;
    const pool = Array.from({ length: 15 }, (_, i) => min + i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    columns.push(pool.slice(0, 5));
  }

  const matrix: number[][] = [];
  for (let r = 0; r < 5; r++) {
    const row: number[] = [];
    for (let c = 0; c < 5; c++) {
      if (r === 2 && c === 2) {
        row.push(0);
      } else {
        row.push(columns[c][r]);
      }
    }
    matrix.push(row);
  }
  return matrix;
}

const BINGO_COLS = [
  { letter: 'B', min: 1, max: 15, color: 'text-blue-400' },
  { letter: 'I', min: 16, max: 30, color: 'text-red-400' },
  { letter: 'N', min: 31, max: 45, color: 'text-amber-400' },
  { letter: 'G', min: 46, max: 60, color: 'text-emerald-400' },
  { letter: 'O', min: 61, max: 75, color: 'text-purple-400' },
];

export const GameView: React.FC<GameViewProps> = ({
  currentBall,
  drawnBalls,
  mySelectedCardIds,
  totalPool,
}) => {
  const getBallLetter = (n: number) => {
    if (n <= 15) return 'B';
    if (n <= 30) return 'I';
    if (n <= 45) return 'N';
    if (n <= 60) return 'G';
    return 'O';
  };

  const drawnSet = new Set(drawnBalls);
  const cardCount = mySelectedCardIds.length;

  return (
    <div className="flex flex-col h-full w-full max-w-md mx-auto select-none justify-between overflow-hidden p-1.5 gap-1.5">
      
      {/* 1. TOP HEADER - CALLER & POOL */}
      <div className="shrink-0 px-2.5 py-1.5 rounded-xl bg-[#121824] border border-[#222E44] flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-black font-black flex flex-col items-center justify-center shadow-md shadow-[#F59E0B]/20 shrink-0">
            <span className="text-[8px] font-black tracking-widest leading-none">
              {currentBall ? getBallLetter(currentBall) : '--'}
            </span>
            <span className="text-lg leading-none font-black mt-0.5">
              {currentBall ?? '--'}
            </span>
          </div>

          <div>
            <div className="flex items-center space-x-1 text-[11px] text-[#10B981] font-extrabold">
              <Volume2 className="w-3 h-3 animate-pulse text-[#10B981]" />
              <span>{drawnBalls.length} CALLED</span>
            </div>
            <span className="text-[9px] text-gray-400 font-bold block uppercase tracking-wider">
              {currentBall ? `BALL #${drawnBalls.length}` : 'WAITING...'}
            </span>
          </div>
        </div>

        <div className="text-right">
          <span className="text-[8px] text-gray-400 font-bold uppercase tracking-wider block">POT PRIZE</span>
          <span className="text-sm font-black text-[#F59E0B]">
            {totalPool.toFixed(1)} <span className="text-[9px] text-gray-400 font-normal">ETB</span>
          </span>
        </div>
      </div>

      {/* 2. RECENT CALLED STRIP */}
      <div className="shrink-0 flex items-center space-x-1 overflow-x-auto py-0.5 scrollbar-none min-h-[26px]">
        {drawnBalls.length === 0 ? (
          <span className="text-[10px] text-gray-500 italic px-1">First ball rolling...</span>
        ) : (
          drawnBalls.slice(-10).reverse().map((b, i) => (
            <div
              key={b}
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-black shrink-0 border ${
                i === 0
                  ? 'bg-[#F59E0B] text-black border-[#F59E0B]'
                  : 'bg-[#182132] text-gray-300 border-[#222E44]'
              }`}
            >
              {getBallLetter(b)}{b}
            </div>
          ))
        )}
      </div>

      {/* 3. ACTIVE USER CARDS (1, 2, 3, or 4) */}
      <div
        className={`flex-1 min-h-0 w-full grid gap-1.5 items-stretch ${
          cardCount === 1
            ? 'grid-cols-1 max-w-[320px] mx-auto'
            : cardCount === 2
            ? 'grid-cols-2'
            : 'grid-cols-2 grid-rows-2'
        }`}
      >
        {mySelectedCardIds.map((cardId) => {
          const matrix = getCardMatrix(cardId);
          return (
            <div
              key={cardId}
              className="flex flex-col bg-[#121824] border border-[#222E44] rounded-xl p-1 justify-between min-h-0 overflow-hidden"
            >
              <div className="flex justify-between items-center text-[9px] font-black px-0.5 text-gray-300 mb-0.5 shrink-0">
                <span className="text-[#F59E0B] leading-none">#{cardId}</span>
                <span className="text-[8px] text-gray-500 font-semibold uppercase leading-none">5-Line</span>
              </div>

              <div className="grid grid-cols-5 gap-0.5 text-center font-black text-[9px] text-gray-400 mb-0.5 shrink-0">
                <span>B</span>
                <span>I</span>
                <span>N</span>
                <span>G</span>
                <span>O</span>
              </div>

              <div className="grid grid-cols-5 grid-rows-5 gap-0.5 flex-1 min-h-0">
                {matrix.flat().map((num, idx) => {
                  const isFree = num === 0;
                  const isHit = isFree || drawnSet.has(num);

                  return (
                    <div
                      key={idx}
                      className={`rounded flex items-center justify-center font-black leading-none select-none transition-colors ${
                        cardCount === 1 ? 'text-xs' : 'text-[10px]'
                      } ${
                        isHit
                          ? 'bg-[#10B981] text-black font-extrabold shadow-sm'
                          : 'bg-[#182132] text-gray-200 border border-[#222E44]/50'
                      }`}
                    >
                      {isFree ? '★' : num}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. MASTER CALLING BOARD (1 - 75) FILLS THE EMPTY BOTTOM SPACE */}
      <div className="shrink-0 bg-[#0E131C] border border-[#222E44] rounded-xl p-1.5 flex flex-col gap-1">
        <div className="flex justify-between items-center px-1">
          <span className="text-[8px] uppercase tracking-wider text-gray-400 font-bold">
            Master Calling Board (1-75)
          </span>
          <span className="text-[8px] font-mono text-gray-400">
            {drawnBalls.length}/75
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          {BINGO_COLS.map((col) => {
            const numbers = Array.from({ length: 15 }, (_, i) => col.min + i);
            return (
              <div key={col.letter} className="flex items-center gap-1">
                <span className={`w-3.5 text-center font-black text-[10px] shrink-0 ${col.color}`}>
                  {col.letter}
                </span>
                <div className="grid flex-1 gap-0.5" style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}>                  {numbers.map((n) => {
                    const isCalled = drawnSet.has(n);
                    const isCurrent = currentBall === n;

                    return (
                      <div
                        key={n}
                        className={`h-4 rounded flex items-center justify-center font-mono text-[8px] font-bold transition-all ${
                          isCurrent
                            ? 'bg-[#F59E0B] text-black font-black animate-pulse'
                            : isCalled
                            ? 'bg-[#10B981] text-black font-extrabold'
                            : 'bg-[#151D2A] text-gray-400'
                        }`}
                      >
                        {n}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
};