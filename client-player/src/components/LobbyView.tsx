// client-player/src/components/LobbyView.tsx
import React, { useState } from 'react';
import { Clock, Coins, Layers, Search, AlertCircle, ArrowUpRight } from 'lucide-react';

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
  stakeAmount: number;
  selectedCardIds: number[];
  lockedCards: LockedCardInfo[];
  walletBalance: number;
  onOpenWallet: () => void;
  onToggleCard: (cardId: number) => void;
}

const TOTAL_CARDS = 600;

export const LobbyView: React.FC<LobbyViewProps> = ({
  currentUserId,
  timeRemaining,
  roomStatus,
  totalPool,
  stakeAmount,
  selectedCardIds,
  lockedCards,
  walletBalance,
  onOpenWallet,
  onToggleCard,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const lockedMap = new Map<number, LockedCardInfo>();
  lockedCards.forEach((c) => lockedMap.set(c.cardId, c));

  const allCardIds = Array.from({ length: TOTAL_CARDS }, (_, i) => i + 1);

  const filteredCards = allCardIds.filter((id) => {
    if (!searchQuery) return true;
    return id.toString().includes(searchQuery.trim());
  });

  const isBalanceZero = walletBalance <= 0;

  return (
    <div className="flex flex-col h-full space-y-3 pb-6">
      {/* STATUS & POT CARD */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-3 rounded-2xl bg-[#121824] border border-[#1E293B] flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
            <Clock className="w-4 h-4 animate-pulse" />
          </div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">
              {roomStatus === 'COUNTDOWN' ? 'Starting in' : 'Lobby'}
            </span>
            <span className="text-base font-black font-mono text-white">
              00:{timeRemaining.toString().padStart(2, '0')}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-[#121824] border border-[#1E293B] flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center text-[#10B981]">
            <Coins className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">
              Total Pot
            </span>
            <span className="text-base font-black font-mono text-emerald-400">
              {totalPool.toFixed(2)} <span className="text-[10px] text-gray-400">ETB</span>
            </span>
          </div>
        </div>
      </div>

      {/* ZERO BALANCE WARNING BANNER */}
      {isBalanceZero && (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs animate-in fade-in duration-200">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
            <div>
              <p className="font-black text-amber-400">0.00 ETB Balance</p>
              <p className="text-[10px] text-gray-400">Deposit to unlock and pick cards ({stakeAmount} ETB/card)</p>
            </div>
          </div>
          <button
            onClick={onOpenWallet}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-black font-black text-[11px] uppercase tracking-wider transition-all shadow-md shadow-amber-500/20"
          >
            <span>Deposit</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* CARD PICKER BAR */}
      <div className="p-3 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Layers className="w-4 h-4 text-[#F59E0B]" />
            <span className="text-xs font-black tracking-wide text-white uppercase">
              Choose Cards (1 - 600)
            </span>
          </div>
          <div className="text-xs font-bold text-gray-400">
            Selected:{' '}
            <span className="text-amber-400 font-mono font-black">{selectedCardIds.length}</span>
            <span className="text-[10px] text-gray-500 ml-1">
              ({selectedCardIds.length * stakeAmount} ETB)
            </span>
          </div>
        </div>

        {/* SEARCH INPUT */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="number"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search card number..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0E131C] border border-[#222E44] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500 font-mono"
          />
        </div>
      </div>

      {/* 600-CARD GRID */}
      <div className="flex-1 min-h-[300px] overflow-y-auto pr-1">
        <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
          {filteredCards.map((cardId) => {
            const isSelectedByMe = selectedCardIds.includes(cardId);
            const lock = lockedMap.get(cardId);
            const isLockedByOther = lock && lock.userId !== currentUserId;

            let cardClasses =
              'relative h-12 rounded-xl flex flex-col items-center justify-center font-mono text-xs font-black transition-all active:scale-95 border ';

            if (isSelectedByMe) {
              cardClasses += 'bg-amber-500 border-amber-400 text-black shadow-lg shadow-amber-500/30 scale-[1.02]';
            } else if (isLockedByOther) {
              cardClasses += 'bg-[#181F2C] border-[#2A374E] text-gray-500 cursor-not-allowed opacity-60';
            } else if (isBalanceZero) {
              cardClasses += 'bg-[#121824] border-[#1E293B] text-gray-400 hover:border-amber-500/50 hover:bg-[#1A2332]';
            } else {
              cardClasses += 'bg-[#121824] border-[#1E293B] text-gray-200 hover:border-amber-500 hover:bg-[#1A2332]';
            }

            return (
              <button
                key={cardId}
                disabled={Boolean(isLockedByOther)}
                onClick={() => onToggleCard(cardId)}
                className={cardClasses}
              >
                <span>#{cardId}</span>
                {isSelectedByMe && (
                  <span className="text-[8px] font-sans font-bold uppercase tracking-wider text-black">
                    MINE
                  </span>
                )}
                {isLockedByOther && (
                  <span className="text-[7px] font-sans font-bold uppercase tracking-tight text-red-400 truncate max-w-[90%]">
                    @{lock?.username || 'TAKEN'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};