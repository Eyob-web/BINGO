import React from 'react';
import { Wallet, Lock, AlertCircle } from 'lucide-react';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmPurchase: (walletType: 'MAIN' | 'BONUS') => void;
  selectedCardsCount: number;
  cardPrice: number;
  mainBalance: number;
  bonusBalance: number;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  onConfirmPurchase,
  selectedCardsCount,
  cardPrice,
  mainBalance,
  bonusBalance
}) => {
  if (!isOpen) return null;

  const totalCost = selectedCardsCount * cardPrice;
  const canAffordMain = mainBalance >= totalCost;
  const canAffordBonus = bonusBalance >= totalCost;
  const requiresSplit = !canAffordBonus && (bonusBalance + mainBalance) >= totalCost && bonusBalance > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-3xl bg-[#0A0D14] border border-[#1E293B] overflow-hidden shadow-2xl relative">
        
        {/* Header */}
        <div className="bg-[#121824] p-5 border-b border-[#1E293B] text-center relative">
          <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-white text-xl">✕</button>
          <h2 className="text-lg font-black text-white uppercase tracking-wider">Confirm Purchase</h2>
          <p className="text-sm text-gray-400 mt-1">
            {selectedCardsCount} Cards × {cardPrice} ETB = <span className="text-amber-400 font-bold">{totalCost} ETB</span>
          </p>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs text-center text-gray-400 mb-2 font-bold uppercase tracking-wider">Select Funding Source</p>

          {/* MAIN WALLET BUTTON */}
          <button
            onClick={() => onConfirmPurchase('MAIN')}
            disabled={!canAffordMain && !requiresSplit} // Only disable if totally broke
            className={`w-full p-4 rounded-2xl border-2 flex items-center justify-between transition-all active:scale-95
              ${canAffordMain || requiresSplit ? 'bg-[#121824] border-[#10B981]/50 hover:bg-[#1A2332]' : 'bg-[#121824]/50 border-red-500/20 opacity-50 cursor-not-allowed'}
            `}
          >
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-[#10B981]/10 flex items-center justify-center text-[#10B981]">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="text-left">
                <p className="font-bold text-white text-sm">Main Balance</p>
                <p className="text-xs text-gray-500">Withdrawable Cash</p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-black text-[#10B981]">{mainBalance.toFixed(2)}</p>
              <p className="text-[10px] text-gray-500 uppercase">ETB</p>
            </div>
          </button>

          {/* BONUS WALLET BUTTON */}
          <button
            onClick={() => onConfirmPurchase('BONUS')}
            disabled={bonusBalance === 0}
            className={`w-full p-4 rounded-2xl border-2 flex items-center justify-between transition-all active:scale-95
              ${bonusBalance > 0 ? 'bg-[#121824] border-[#F59E0B]/50 hover:bg-[#1A2332]' : 'bg-[#121824]/50 border-gray-800 opacity-50 cursor-not-allowed'}
            `}
          >
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-[#F59E0B]/10 flex items-center justify-center text-[#F59E0B]">
                <Lock className="w-5 h-5" />
              </div>
              <div className="text-left">
                <p className="font-bold text-white text-sm">Bonus Balance</p>
                <p className="text-xs text-gray-500">Locked for Wagering</p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-black text-[#F59E0B]">{bonusBalance.toFixed(2)}</p>
              <p className="text-[10px] text-gray-500 uppercase">ETB</p>
            </div>
          </button>

          {/* Smart Split Warning message */}
          {requiresSplit && bonusBalance > 0 && (
            <div className="p-3 mt-2 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
              <p className="text-[10px] text-gray-400">
                <span className="text-[#F59E0B] font-bold">Smart Checkout:</span> You don't have enough bonus cash to cover all {selectedCardsCount} cards. The system will use your {bonusBalance.toFixed(2)} ETB Bonus first, and deduct the remaining {(totalCost - bonusBalance).toFixed(2)} ETB from your Main Balance.
              </p>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};