// client-player/src/components/TopHeader.tsx
import React from 'react';
import { User, Plus } from 'lucide-react';

interface TopHeaderProps {
  username: string;
  balance: number;
  onOpenDeposit: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({ username, balance, onOpenDeposit }) => {
  return (
    <header className="flex items-center justify-between px-4 py-3 bg-[#0B0F15] border-b border-[#182132]">
      {/* User profile */}
      <div className="flex items-center space-x-3">
        <div className="w-10 h-10 rounded-full bg-[#182132] border border-[#222E44] flex items-center justify-center text-gray-300">
          <User className="w-5 h-5 text-gray-400" />
        </div>
        <div>
          <span className="text-[10px] tracking-wider uppercase text-gray-400 font-semibold block">WELCOME BACK</span>
          <span className="text-sm font-bold text-white tracking-wide">@{username}</span>
        </div>
      </div>

      {/* Balance Pill with Green Plus */}
      <div 
        onClick={onOpenDeposit}
        className="flex items-center bg-[#121824] border border-[#222E44] hover:border-[#10B981]/50 cursor-pointer rounded-xl px-3 py-1.5 space-x-3 transition-colors"
      >
        <div className="text-right">
          <span className="text-[9px] uppercase tracking-wider text-gray-400 font-bold block">BALANCE</span>
          <div className="flex items-baseline space-x-1">
            <span className="text-sm font-extrabold text-white">{balance.toFixed(2)}</span>
            <span className="text-[10px] font-bold text-gray-400">ETB</span>
          </div>
        </div>
        <div className="w-6 h-6 rounded-lg bg-[#10B981] flex items-center justify-center text-black shadow-sm shadow-[#10B981]/30">
          <Plus className="w-4 h-4 stroke-[3]" />
        </div>
      </div>
    </header>
  );
};