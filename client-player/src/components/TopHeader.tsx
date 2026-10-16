import { useState } from 'react';
import { Plus, User } from 'lucide-react';
import { ProfileModal } from './ProfileModal';

export const TopHeader = ({ balance, user, onDeposit }: any) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const displayName = user?.username || user?.first_name || 'Player';
  
  // Safely extract the ID from the Telegram user object
  const userId = user?.id || user?.userId;

  return (
    <>
      <div className="w-full flex items-center justify-between p-3 bg-[#0A0D14] border-b border-[#1E293B]">
        
        {/* LEFT: Clickable Profile Area (Forced transparent to beat Telegram CSS) */}
        <button 
          onClick={() => setIsProfileOpen(true)}
          className="flex items-center space-x-2 text-left bg-transparent border-none outline-none active:scale-95 transition-transform"
        >
           <div className="shrink-0 w-10 h-10 rounded-full bg-[#1E293B] flex items-center justify-center text-amber-500 font-black text-lg border border-[#2A374E] relative shadow-lg">
              {displayName.charAt(0).toUpperCase()}
              <div className="absolute -bottom-1 -right-1 bg-emerald-500 rounded-full p-0.5 border-2 border-[#0A0D14]">
                <User className="w-3 h-3 text-black" />
              </div>
           </div>
           <div className="flex flex-col justify-center">
              <p className="text-[9px] text-emerald-400 font-bold uppercase tracking-wider">Profile</p>
              <p className="font-bold text-white text-xs truncate max-w-[80px]">@{displayName}</p>
           </div>
        </button>

        {/* RIGHT: Balance & Deposit */}
        <div className="flex items-center space-x-2 shrink-0">
           <div className="bg-[#121824] border border-[#1E293B] rounded-xl px-2.5 py-1 flex flex-col items-end">
              <span className="text-[8px] text-gray-500 font-bold uppercase leading-tight">Main</span>
              <span className="font-black text-emerald-400 text-sm font-mono leading-tight">{Number(balance || 0).toFixed(2)}</span>
           </div>
           <button 
              onClick={onDeposit} 
              className="shrink-0 w-10 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center text-black shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
           >
              <Plus className="w-6 h-6" />
           </button>
        </div>
      </div>

      {userId && (
        <ProfileModal 
          isOpen={isProfileOpen} 
          onClose={() => setIsProfileOpen(false)} 
          userId={String(userId)} 
          username={displayName} 
        />
      )}
    </>
  );
}