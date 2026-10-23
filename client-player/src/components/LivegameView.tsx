import React, { useEffect, useRef, useState } from 'react';
import { Crown, Check, Volume2, VolumeX } from 'lucide-react';

interface LiveGameViewProps {
  drawnNumbers: number[]; 
  lastBall: number | null; 
  myCards: { cardId: number; grid: number[][] }[]; 
  onBingoWin: (winningCards: number[]) => void;
  totalPool?: number;
}

const checkBingo = (grid: number[][], drawn: Set<number>) => {
  for (let i = 0; i < 5; i++) {
    let rowWin = true, colWin = true;
    for (let j = 0; j < 5; j++) {
      if (i === 2 && j === 2) continue;
      if (!drawn.has(grid[i][j])) rowWin = false;
      if (!drawn.has(grid[j][i])) colWin = false;
    }
    if (rowWin || colWin) return true;
  }
  let d1 = true, d2 = true;
  for (let i = 0; i < 5; i++) {
    if (i === 2) continue;
    if (!drawn.has(grid[i][i])) d1 = false;
    if (!drawn.has(grid[i][4 - i])) d2 = false;
  }
  if (d1 || d2) return true;
  
    // 3. Check Four Corners
    const cornersWin = 
      drawn.has(grid[0][0]) && // Top-Left
      drawn.has(grid[0][4]) && // Top-Right
      drawn.has(grid[4][0]) && // Bottom-Left
      drawn.has(grid[4][4]);   // Bottom-Right
      
    return cornersWin;
};

export const LiveGameView: React.FC<LiveGameViewProps> = ({ drawnNumbers, lastBall, myCards, onBingoWin, totalPool }) => {
  // Unmuted by default so audio plays automatically
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const announcedBallsRef = useRef<Set<number>>(new Set());
  const winClaimedRef = useRef(false);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const drawnSet = new Set(drawnNumbers);

  const getBallLetter = (n: number | null) => {
    if (!n) return '';
    if (n <= 15) return 'B';
    if (n <= 30) return 'I';
    if (n <= 45) return 'N';
    if (n <= 60) return 'G';
    return 'O';
  };

  useEffect(() => {
    if (winClaimedRef.current) return;
    const winningCards: number[] = [];
    for (const card of myCards) {
      if (checkBingo(card.grid, drawnSet)) winningCards.push(card.cardId);
    }
    if (winningCards.length > 0) {
      winClaimedRef.current = true;
      onBingoWin(winningCards);
    }
  }, [drawnNumbers, myCards, onBingoWin]);

  // Sequential audio player: Plays the Letter MP3 first, then the Number MP3
  useEffect(() => {
    if (!lastBall || isAudioMuted) return;
    if (announcedBallsRef.current.has(lastBall)) return;
    announcedBallsRef.current.add(lastBall);

    const letter = getBallLetter(lastBall);

    try {
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
        currentAudioRef.current.currentTime = 0;
      }

      const letterAudio = new Audio(`/audio/${letter}.mp3`);
      const numberAudio = new Audio(`/audio/${lastBall}.mp3`);

      currentAudioRef.current = letterAudio;

      let numberTriggered = false;
      const playNumber = () => {
        if (numberTriggered) return;
        numberTriggered = true;
        currentAudioRef.current = numberAudio;
        numberAudio.play().catch(() => {});
      };

      letterAudio.onended = () => {
        playNumber();
      };

      // Fallback transition if onended is delayed
      const fallbackTimer = setTimeout(() => {
        playNumber();
      }, 700);

      letterAudio.play().catch(() => {
        clearTimeout(fallbackTimer);
        playNumber();
      });
    } catch (err) {}

    return () => {
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
      }
    };
  }, [lastBall, isAudioMuted]);

  const columns = [
    { label: 'B', color: 'text-blue-400' },
    { label: 'I', color: 'text-purple-400' },
    { label: 'N', color: 'text-pink-400' },
    { label: 'G', color: 'text-[#10B981]' },
    { label: 'O', color: 'text-[#F59E0B]' }
  ];
  const cardCount = myCards.length;
  const isQuad = cardCount >= 3;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#0B0F15] p-2 space-y-1.5 select-none">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#121824] border border-[#222E44] rounded-xl shrink-0">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-[#10B981] animate-ping" />
          <span className="text-[10px] uppercase font-bold text-[#10B981]">LIVE DRAW</span>
        </div>
        
        <div className="flex items-center space-x-2">
          <div className="w-12 h-12 rounded-full bg-gradient-to-b from-[#FCD34D] to-[#F59E0B] p-0.5 shadow-md shadow-[#F59E0B]/30 flex items-center justify-center text-black font-black text-xl border-2 border-white">
            {getBallLetter(lastBall)}{lastBall || '--'}
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {totalPool !== undefined && (
            <div className="flex flex-col items-end">
              <span className="text-[8px] text-gray-400 font-bold uppercase tracking-wider">Possible Win</span>
              <span className="text-xs font-black text-emerald-400 font-mono">{Number(totalPool).toFixed(2)}</span>
            </div>
          )}

          <div className="flex items-center space-x-1.5">
            <span className="text-[10px] text-gray-400 font-semibold">{drawnNumbers.length}/75</span>
            <button 
              onClick={() => setIsAudioMuted(!isAudioMuted)} 
              className={`p-1.5 rounded-lg transition-colors ${isAudioMuted ? 'bg-red-500/20 text-red-400' : 'bg-[#182132] text-[#10B981]'}`}
            >
              {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <div className={`flex-1 grid gap-1.5 min-h-0 ${cardCount === 1 ? 'grid-cols-1 max-w-xs mx-auto w-full' : cardCount === 2 ? 'grid-cols-2' : 'grid-cols-2 grid-rows-2'}`}>
        {myCards.map((c) => (
          <div key={c.cardId} className={`bg-[#121824] border border-[#222E44] rounded-xl flex flex-col justify-between overflow-hidden shadow-md ${isQuad ? 'p-1' : 'p-2.5'}`}>
            <div className="flex items-center justify-between px-1 mb-0.5 shrink-0">
              <span className={`font-black text-[#F59E0B] ${isQuad ? 'text-[9px]' : 'text-xs'}`}>Card #{c.cardId}</span>
              <span className={`text-gray-500 font-semibold ${isQuad ? 'text-[8px]' : 'text-[10px]'}`}>HAGERE</span>
            </div>
            <div className="grid grid-cols-5 gap-0.5 text-center font-black shrink-0 mb-0.5">
              {columns.map((col) => <div key={col.label} className={`rounded bg-[#182132] ${col.color} ${isQuad ? 'py-0 text-[8px]' : 'py-0.5 text-[10px]'}`}>{col.label}</div>)}
            </div>
            <div className="grid grid-cols-5 gap-0.5 flex-2 min-h-0">
              {c.grid.map((row, r) => row.map((val, colIdx) => {
                  const isCenter = r === 2 && colIdx === 2;
                  const isDaubed = isCenter || drawnSet.has(val);
                  if (isCenter) return (
                      <div key="center-free" className="rounded bg-[#2B2111] border border-[#F59E0B]/70 flex flex-col items-center justify-center text-[#F59E0B] aspect-square">
                        <Crown className={isQuad ? 'w-2 h-2 fill-[#F59E0B]' : 'w-3 h-3 fill-[#F59E0B]'} />
                        <span className="text-[6px] font-black leading-none">FREE</span>
                      </div>
                  );
                  return (
                    <div key={`${r}-${colIdx}`} className={`relative rounded flex items-center justify-center font-black aspect-square transition-colors duration-200 ${isQuad ? 'text-[9px]' : 'text-sm'} ${isDaubed ? 'bg-[#10B981] border border-[#10B981] text-black shadow-sm font-black' : 'bg-[#141A26] border border-[#222E44] text-white'}`}>
                      {val}{isDaubed && <Check className={`stroke-[4] absolute bottom-0.5 right-0.5 opacity-60 ${isQuad ? 'w-1.5 h-1.5' : 'w-2 h-2'}`} />}
                    </div>
                  );
              }))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};