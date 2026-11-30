import { Plus, User } from 'lucide-react';

interface TopHeaderProps {
  isConnected?: boolean;
  balance: number;
  user: any;
  onDeposit: () => void;
  onOpenProfile?: () => void;
}

export const TopHeader = ({
  isConnected = false,
  balance,
  user,
  onDeposit,
  onOpenProfile
}: TopHeaderProps) => {
  const displayName = user?.username || user?.first_name || 'Player';

  return (
    <div className="flex items-center justify-between px-4 py-3 bg-[#0A0D14] border-b border-[#1E293B]">
      {/* CLICKABLE PROFILE & BRANDING */}
      <button
        onClick={onOpenProfile}
        className="flex items-center space-x-3 text-left hover:bg-[#121824] p-1.5 -ml-1.5 rounded-2xl transition-all active:scale-95"
      >
        <div className="w-10 h-10 rounded-full bg-[#1E293B] flex items-center justify-center text-amber-500 font-black text-lg border border-[#2A374E] relative shadow-lg">
          {displayName.charAt(0).toUpperCase()}
          <div className="absolute -bottom-1 -right-1 bg-emerald-500 rounded-full p-0.5 border-2 border-[#0A0D14]">
            <User className="w-3 h-3 text-black" />
          </div>
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
              Musika Bingo
            </span>
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected ? 'bg-emerald-400' : 'bg-red-500 animate-pulse'
              }`}
              title={isConnected ? 'Connected' : 'Reconnecting...'}
            />
          </div>
          <p className="font-bold text-white text-xs leading-tight">@{displayName}</p>
        </div>
      </button>

      {/* MAIN BALANCE & DEPOSIT BUTTON */}
      <div className="flex items-center space-x-2.5">
        <div className="bg-[#121824] border border-[#1E293B] rounded-xl px-3 py-1.5 flex flex-col items-end">
          <span className="text-[9px] text-gray-500 font-bold uppercase">Main Balance</span>
          <span className="font-black text-emerald-400 font-mono text-sm">
            {Number(balance || 0).toFixed(2)} ETB
          </span>
        </div>
        <button
          onClick={onDeposit}
          className="w-10 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center text-black shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};