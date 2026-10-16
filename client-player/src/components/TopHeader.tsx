import { Plus } from 'lucide-react';

export const TopHeader = ({ balance, user, onDeposit }: any) => {
  const displayName = user?.username || user?.first_name || 'Player';
  
  return (
    <div className="flex items-center justify-between p-4 bg-[#0A0D14] border-b border-[#1E293B]">
      <div className="flex items-center space-x-3">
         <div className="w-10 h-10 rounded-full bg-[#1E293B] flex items-center justify-center text-amber-500 font-black text-lg border border-[#2A374E]">
            {displayName.charAt(0).toUpperCase()}
         </div>
         <div>
            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Welcome Back</p>
            <p className="font-bold text-white text-sm">@{displayName}</p>
         </div>
      </div>
      <div className="flex items-center space-x-3">
         <div className="bg-[#121824] border border-[#1E293B] rounded-xl px-3 py-1.5 flex flex-col items-end">
            <span className="text-[9px] text-gray-500 font-bold uppercase">Balance</span>
            <span className="font-black text-emerald-400 font-mono">{Number(balance || 0).toFixed(2)} ETB</span>
         </div>
         <button onClick={onDeposit} className="w-10 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center text-black shadow-lg shadow-emerald-500/20 active:scale-95 transition-all">
            <Plus className="w-6 h-6" />
         </button>
      </div>
    </div>
  );
}