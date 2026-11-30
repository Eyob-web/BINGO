import React, { useState, useMemo, memo } from 'react';
import { Clock, Layers, Search, AlertCircle, ArrowUpRight, ArrowDownLeft, Trophy } from 'lucide-react';

interface LobbyViewProps {
  timeRemaining: number;
  roomStatus: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'GAME_OVER';
  totalPool: number;
  stakeAmount: number;
  selectedCardIds: number[];
  takenCards: any[];
  walletBalance: number;
  otherWalletBalance?: number;
  onOpenWallet: (tab: 'DEPOSIT' | 'WITHDRAW') => void;
  onToggleCard: (cardId: number) => void;
}

const TOTAL_CARDS = 600;

// 🚨 LOBBY LAG FIX: Prevents all 600 buttons from re-rendering every second.
const MemoizedCardGrid = memo(({ filteredCards, selectedString, takenString, isBalanceZero, onToggleCard }: any) => {
  const parsedSelected = selectedString ? selectedString.split(',').map(Number) : [];
  const parsedTaken = takenString ? takenString.split(',').map(Number) : [];

  return (
    <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
      {filteredCards.map((cardId: number) => {
        const isSelectedByMe = parsedSelected.includes(cardId);
        const isLockedByOther = parsedTaken.includes(cardId) && !isSelectedByMe;
        const isDisabled = isLockedByOther;

        let cardClasses = 'relative h-12 rounded-xl flex flex-col items-center justify-center font-mono text-xs font-black transition-all active:scale-95 border ';
        if (isSelectedByMe) cardClasses += 'bg-amber-500 border-amber-400 text-black shadow-lg shadow-amber-500/30 scale-[1.02]';
        else if (isLockedByOther) cardClasses += 'bg-[#181F2C] border-[#2A374E] text-gray-500 cursor-not-allowed opacity-60';
        else if (isBalanceZero) cardClasses += 'bg-[#121824] border-[#1E293B] text-gray-400 hover:border-amber-500/50 hover:bg-[#1A2332]';
        else cardClasses += 'bg-[#121824] border-[#1E293B] text-gray-200 hover:border-amber-500 hover:bg-[#1A2332]';

        return (
          <button key={cardId} disabled={isDisabled} onClick={() => onToggleCard(cardId)} className={cardClasses}>
            <span>#{cardId}</span>
            {isSelectedByMe && <span className="text-[8px] font-sans font-bold uppercase tracking-wider text-black">MINE</span>}
            {isLockedByOther && <span className="text-[7px] font-sans font-bold uppercase tracking-tight text-red-400 truncate max-w-[90%]">TAKEN</span>}
          </button>
        );
      })}
    </div>
  );
});

export const LobbyView: React.FC<LobbyViewProps> = ({
  timeRemaining,
  roomStatus,
  totalPool,
  stakeAmount,
  selectedCardIds,
  takenCards,
  walletBalance,
  otherWalletBalance = 0,
  onOpenWallet,
  onToggleCard
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredCards = useMemo(() => {
    return Array.from({ length: TOTAL_CARDS }, (_, i) => i + 1).filter(
      (id) => !searchQuery || id.toString().includes(searchQuery.trim())
    );
  }, [searchQuery]);

  // Only show Low Balance when BOTH Main and Bonus wallets are below card price
  const isBalanceZero = walletBalance < stakeAmount && otherWalletBalance < stakeAmount;

  // Always forward click to App/Backend so Smart Wallet Auto-Fallback or Insufficient Balance alert runs
  const handleCardClick = (cardId: number) => {
    onToggleCard(cardId);
  };

  const selectedString = selectedCardIds.join(',');
  const takenString = takenCards.map(c => (typeof c === 'object' ? c.cardId : c)).join(',');

  return (
    <div className="flex flex-col h-full space-y-3 pb-6 px-3">
      <div className="grid grid-cols-2 gap-3 mt-4">
        <button
          onClick={() => onOpenWallet('DEPOSIT')}
          className="flex items-center justify-center space-x-2 bg-emerald-500 hover:bg-emerald-400 text-black py-2.5 rounded-xl font-black text-xs uppercase tracking-wide shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
        >
          <ArrowDownLeft className="w-4 h-4" /><span>Deposit</span>
        </button>
        <button
          onClick={() => onOpenWallet('WITHDRAW')}
          className="flex items-center justify-center space-x-2 bg-[#1E293B] hover:bg-[#2A374E] text-white py-2.5 rounded-xl font-black text-xs uppercase tracking-wide border border-[#2A374E] active:scale-95 transition-all"
        >
          <ArrowUpRight className="w-4 h-4" /><span>Withdraw</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-3 rounded-2xl bg-[#121824] border border-[#1E293B] flex items-center space-x-3">
          <span className="text-[8px] text-[green]">ጨዋታው ሊጀምር ነው የቀረው</span><div className="w-9 h-9 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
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
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <Trophy className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] text-amber-500 font-bold uppercase tracking-wider block">ደራሽ</span>
            <span className="text-base font-black font-mono text-emerald-400">
              {Number(totalPool).toFixed(2)} <span className="text-[10px] text-gray-400">ETB</span>
            </span>
          </div>
        </div>
      </div>

      {isBalanceZero && (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs animate-in fade-in duration-200">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
            <div>
              <p className="font-black text-amber-400">ብር የሎትም ገቢ በማረግ ወይም ጏደኛ ይጋብዙ</p>
              <p className="text-[10px] text-gray-400">Deposit to unlock cards ({stakeAmount} ETB/card)</p>
            </div>
          </div>
        </div>
      )}

      <div className="p-3 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Layers className="w-4 h-4 text-[#F59E0B]" />
            <span className="text-xs font-black tracking-wide text-white uppercase">Choose Cards (1-600)</span>
          </div>
          <div className="text-xs font-bold text-gray-400">
            My Stake: <span className="text-amber-400 font-mono font-black">{selectedCardIds.length * stakeAmount}</span>
            <span className="text-[10px] text-gray-500 ml-1">ETB</span>
          </div>
        </div>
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

      <div className="flex-1 min-h-[300px] overflow-y-auto pr-1 pb-10">
        <MemoizedCardGrid
          filteredCards={filteredCards}
          selectedString={selectedString}
          takenString={takenString}
          isBalanceZero={isBalanceZero}
          onToggleCard={handleCardClick}
        />
      </div>
    </div>
  );
};