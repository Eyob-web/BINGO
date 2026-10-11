// client-player/src/components/WinCelebrationModal.tsx
import React from 'react';
import { Trophy, Sparkles, ArrowRight } from 'lucide-react';

interface WinnerInfo {
  userId: number;
  cardId: number;
  pattern: string;
  payout: number;
}

interface WinCelebrationModalProps {
  isOpen: boolean;
  winners: WinnerInfo[];
  currentUserId: number;
  onClose: () => void;
}

export const WinCelebrationModal: React.FC<WinCelebrationModalProps> = ({
  isOpen,
  winners,
  currentUserId,
  onClose,
}) => {
  if (!isOpen) return null;

  const isCurrentUserWinner = winners.some((w) => w.userId === currentUserId);
  const myWinningCard = winners.find((w) => w.userId === currentUserId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in select-none">
      <div className="w-full max-w-sm bg-[#121824] border-2 border-[#F59E0B] rounded-3xl p-6 text-center space-y-4 shadow-2xl shadow-[#F59E0B]/20 relative overflow-hidden">
        {/* Decorative Top Glow */}
        <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-40 h-40 bg-[#F59E0B]/20 rounded-full blur-2xl pointer-events-none" />

        {/* Trophy Icon */}
        <div className="relative mx-auto w-20 h-20 rounded-2xl bg-gradient-to-b from-[#2B2111] to-[#121824] border border-[#F59E0B] flex items-center justify-center shadow-lg shadow-[#F59E0B]/30">
          <Trophy className="w-10 h-10 text-[#F59E0B] animate-bounce" />
          <Sparkles className="w-4 h-4 text-[#FCD34D] absolute -top-1 -right-1" />
        </div>

        {/* Title */}
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-[#F59E0B] block">
            {isCurrentUserWinner ? '🎉 CONGRATULATIONS! 🎉' : 'ROUND FINISHED'}
          </span>
          <h2 className="text-2xl font-black text-white tracking-tight mt-0.5">
            {isCurrentUserWinner ? 'BINGO! YOU WON!' : 'Winners Declared!'}
          </h2>
        </div>

        {/* Payout / Winner Details */}
        {isCurrentUserWinner && myWinningCard ? (
          <div className="p-4 rounded-2xl bg-[#0E2822] border border-[#10B981]/50 space-y-1">
            <span className="text-[10px] uppercase font-bold text-[#10B981] block">YOUR TOTAL PRIZE</span>
            <div className="flex items-baseline justify-center space-x-1.5">
              <span className="text-3xl font-black text-white">+{myWinningCard.payout.toFixed(2)}</span>
              <span className="text-xs font-bold text-[#10B981]">ETB</span>
            </div>
            <span className="text-[11px] text-gray-300 font-semibold block pt-1">
              Winning Card #{myWinningCard.cardId} • {myWinningCard.pattern}
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-gray-400">Better luck next round! Check out the winners:</p>
            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
              {winners.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#182132] border border-[#222E44] text-xs"
                >
                  <div className="text-left">
                    <span className="font-bold text-white block">Player #{w.userId}</span>
                    <span className="text-[10px] text-gray-400">Card #{w.cardId} ({w.pattern})</span>
                  </div>
                  <span className="font-black text-[#F59E0B]">+{w.payout.toFixed(2)} ETB</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Continue Button */}
        <button
          onClick={onClose}
          className="w-full py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-black font-extrabold text-xs tracking-wider flex items-center justify-center space-x-2 shadow-lg shadow-[#F59E0B]/20 transition-all"
        >
          <span>BACK TO LOBBY</span>
          <ArrowRight className="w-4 h-4 stroke-[3]" />
        </button>
      </div>
    </div>
  );
};