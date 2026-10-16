import { useState } from 'react';
import { Plus, User } from 'lucide-react';
import { ProfileModal } from './ProfileModal'; // Ensure this matches where you saved ProfileModal.tsx

export const TopHeader = ({ balance, user, onDeposit }: any) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const displayName = user?.username || user?.first_name || 'Player';
  
  // Safely extract the ID from the Telegram user object
  const userId = user?.id || user?.userId;

  return (
    <>
      <div className="flex items-center justify-between p-4 bg-[#0A0D14] border-b border-[#1E293B]">
        
        {/* CLICKABLE PROFILE TRIGGER */}
        <button 
          onClick={() => setIsProfileOpen(true)}
          className="flex items-center space-x-3 text-left hover:bg-[#121824] p-1.5 -ml-1.5 rounded-2xl transition-all active:scale-95"
        >
           <div className="w-10 h-10 rounded-full bg-[#1E293B] flex items-center justify-center text-amber-500 font-black text-lg border border-[#2A374E] relative shadow-lg">
              {displayName.charAt(0).toUpperCase()}
              {/* Small Profile Badge Indicator */}
              <div className="absolute -bottom-1 -right-1 bg-emerald-500 rounded-full p-0.5 border-2 border-[#0A0D14]">
                <User className="w-3 h-3 text-black" />
              </div>
           </div>
           <div>
              <p className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider animate-pulse">Profile & Rewards</p>
              <p className="font-bold text-white text-sm">@{displayName}</p>
           </div>
        </button>

        <div className="flex items-center space-x-3">
           <div className="bg-[#121824] border border-[#1E293B] rounded-xl px-3 py-1.5 flex flex-col items-end">
              <span className="text-[9px] text-gray-500 font-bold uppercase">Main Balance</span>
              <span className="font-black text-emerald-400 font-mono">{Number(balance || 0).toFixed(2)} ETB</span>
           </div>
           <button onClick={onDeposit} className="w-10 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center text-black shadow-lg shadow-emerald-500/20 active:scale-95 transition-all">
              <Plus className="w-6 h-6" />
           </button>
        </div>
      </div>

      {/* THE MODAL */}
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