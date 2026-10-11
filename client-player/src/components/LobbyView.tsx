// client-player/src/components/LobbyView.tsx
import React from 'react';
import { Timer, Layers, CheckCircle2, Lock } from 'lucide-react';

export interface LockedCardInfo {
  cardId: number;
  userId: number;
  username: string;
}

interface LobbyViewProps {
  currentUserId: number;
  timeRemaining: number;
  roomStatus: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'GAME_OVER';
  totalPool: number;
  stakeAmount?: number;
  selectedCardIds: number[];
  lockedCards: LockedCardInfo[];
  onToggleCard: (cardId: number) => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  currentUserId,
  timeRemaining,
  roomStatus,
  totalPool,
  stakeAmount = 10,
  selectedCardIds,
  lockedCards,
  onToggleCard,
}) => {
  // Generate 50 available cards for the grid selection
  const allCardIds = Array.from({ length: 600 }, (_, i) => i + 1);

  return (
    <div className="flex flex-col h-full max-w-md mx-auto w-full select-none">
      {/* 1. ROOM STATUS & PRIZE POOL BAR */}
      <div className="flex items-center justify-between p-3 rounded-2xl bg-[#121824] border border-[#1E293B] shadow-lg mb-3">
        {/* Countdown Timer */}
        <div className="flex items-center space-x-2.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-inner">
            <Timer className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              {roomStatus === 'COUNTDOWN' ? 'STARTING IN' : 'LOBBY CLOSES'}
            </div>
            <div className="text-xl font-black font-mono text-white tracking-wide">
              00:{timeRemaining < 10 ? `0${timeRemaining}` : timeRemaining}
            </div>
          </div>
        </div>

        {/* Current Prize Pool */}
        <div className="text-right">
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
            PRIZE POT
          </div>
          <div className="text-xl font-black font-mono text-emerald-400">
            {totalPool.toFixed(2)} <span className="text-xs text-gray-400">ETB</span>
          </div>
        </div>
      </div>

      {/* 2. STAKE & MY CARDS SUMMARY */}
      <div className="flex items-center justify-between px-1 mb-2 text-xs font-bold text-gray-400">
        <span className="flex items-center gap-1">
          Stake: <span className="text-white font-mono">{stakeAmount} ETB</span>/card
        </span>
        <span className="flex items-center gap-1 font-mono">
          <Layers className="w-3.5 h-3.5 text-amber-500 inline" />
          My Cards: <span className="text-amber-400">{selectedCardIds.length}</span> / 4
        </span>
      </div>

      {/* 3. CARD SELECTION GRID (SCROLLABLE) */}
      <div className="flex-1 overflow-y-auto pr-0.5 pb-16 touch-pan-y">
        <div className="grid grid-cols-5 gap-2">
          {allCardIds.map((cardId) => {
            const isMine = selectedCardIds.includes(cardId);
            const lockedByOther = lockedCards.find(
              (c) => c.cardId === cardId && c.userId !== currentUserId
            );

            let bgStyle = 'bg-[#151C2A] border-[#222E44] text-gray-300 hover:border-gray-500';
            let label = 'OPEN';
            let labelColor = 'text-gray-500';

            if (isMine) {
              bgStyle = 'bg-amber-500/15 border-amber-500 text-amber-400 shadow-md shadow-amber-500/20';
              label = 'MINE';
              labelColor = 'text-amber-400 font-black';
            } else if (lockedByOther) {
              bgStyle = 'bg-[#0E131C] border-gray-800/80 text-gray-600 opacity-60 cursor-not-allowed';
              label = `@${lockedByOther.username.slice(0, 5)}`;
              labelColor = 'text-gray-600';
            }

            return (
              <button
                key={cardId}
                disabled={Boolean(lockedByOther) || roomStatus !== 'LOBBY'}
                onClick={() => onToggleCard(cardId)}
                className={`flex flex-col items-center justify-center py-2.5 rounded-xl border transition-all active:scale-95 duration-150 ${bgStyle}`}
              >
                <div className="flex items-center space-x-1">
                  <span className="text-sm font-black font-mono">#{cardId}</span>
                  {isMine && <CheckCircle2 className="w-3 h-3 text-amber-400" />}
                  {lockedByOther && <Lock className="w-3 h-3 text-gray-600" />}
                </div>
                <span className={`text-[9px] uppercase tracking-wider truncate max-w-[52px] ${labelColor}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. BOTTOM NOTICE */}
      <div className="fixed bottom-3 left-0 right-0 max-w-md mx-auto px-3 pointer-events-none">
        <div className="bg-[#121824]/90 backdrop-blur-md border border-[#1E293B] rounded-xl py-2 px-3 text-center shadow-2xl">
          <p className="text-[11px] font-semibold text-gray-400">
            {roomStatus === 'COUNTDOWN'
              ? '⏳ Round starting! Get ready to mark your numbers.'
              : selectedCardIds.length === 0
              ? '👉 Select at least 1 card to join the upcoming round'
              : `✅ ${selectedCardIds.length} card(s) locked. Waiting for round start...`}
          </p>
        </div>
      </div>
    </div>
  );
};