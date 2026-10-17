import { useState, useEffect } from 'react';

interface ProfileData {
  userId: string;
  mainBalance: number;
  bonusBalance: number;
  wagering: {
    target: number;
    progress: number;
    remaining: number;
  };
  referral: {
    inviteCount: number;
    totalBonusEarned: number;
    rewardPerInvite: number;
  };
}

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  username?: string;
}

export const ProfileModal = ({ isOpen, onClose, userId, username = 'Player' }: ProfileModalProps) => {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen && userId) {
      setLoading(true);
      const apiUrl = 'https://hagere-bingo-server.onrender.com';
      
      fetch(`${apiUrl}/api/user/profile/${userId}`)
        .then(res => res.json())
        .then(data => {
          setProfile(data);
          setLoading(false);
        })
        .catch(err => {
          console.error("Failed to load profile:", err);
          setLoading(false);
        });
    }
  }, [isOpen, userId]);

  if (!isOpen) return null;

  const botUsername = 'Gojo_Bingo_bot'; 
  const inviteLink = `https://t.me/${botUsername}?start=ref_${userId}`;
  
  const progressPercent = profile && profile.wagering.target > 0
    ? Math.min(100, Math.round((profile.wagering.progress / profile.wagering.target) * 100))
    : 100;

  const handleCopy = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = () => {
    const promoText = `🎰 I'm playing Gojo Bingo! 🇪🇹\n\nWin REAL cash playing live multiplayer bingo right here on Telegram. 💸\n\n🎁 Click my link below to get an instant FREE STARTER BONUS and play with me now! 👇`;
    
    window.open(`https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent(promoText)}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-left">
      <div className="w-full max-w-sm rounded-2xl bg-zinc-900 border border-zinc-800 p-5 text-white shadow-2xl relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-zinc-400 hover:text-white text-xl font-bold">✕</button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-xl font-bold text-emerald-400">
            {username.charAt(0).toUpperCase()}
          </div>
          <div>
            <h3 className="font-bold text-lg leading-tight">{username}</h3>
            <p className="text-xs text-zinc-500">ID: {userId}</p>
          </div>
        </div>

        {loading || !profile ? (
          <div className="py-10 text-center text-zinc-400 text-sm animate-pulse">Loading Profile...</div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div className="p-3 rounded-xl bg-zinc-800/80 border border-zinc-700/60">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1">Main Balance</span>
                <p className="text-xl font-black mt-1">{profile.mainBalance.toFixed(2)} <span className="text-xs font-normal text-zinc-400">ETB</span></p>
                <span className="text-[10px] text-zinc-400">Withdrawable</span>
              </div>

              <div className="p-3 rounded-xl bg-zinc-800/80 border border-amber-500/30">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 flex items-center gap-1">Bonus Balance 🔒</span>
                <p className="text-xl font-black mt-1">{profile.bonusBalance.toFixed(2)} <span className="text-xs font-normal text-zinc-400">ETB</span></p>
                <span className="text-[10px] text-zinc-400">Locked for Wagering</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-800/50 border border-zinc-800 mb-5">
              <div className="flex justify-between items-center text-xs mb-1.5">
                <span className="font-semibold text-zinc-300">Wagering Requirement</span>
                <span className="text-amber-400 font-bold">{progressPercent}%</span>
              </div>
              <div className="w-full bg-zinc-700 h-2 rounded-full overflow-hidden mb-2">
                <div className="bg-amber-400 h-full transition-all duration-500" style={{ width: `${progressPercent}%` }} />
              </div>
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>Wagered: {profile.wagering.progress.toFixed(0)} ETB</span>
                <span>Target: {profile.wagering.target.toFixed(0)} ETB</span>
              </div>
              {profile.wagering.remaining > 0 ? (
                <p className="text-[10px] text-zinc-500 mt-2">
                  Play {profile.wagering.remaining.toFixed(0)} ETB more using bonus funds to transfer bonus to your main cash wallet.
                </p>
              ) : (
                <p className="text-[10px] text-emerald-400 mt-2 font-medium">
                  ✓ Wagering requirement met! Bonus cash unlocks automatically.
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-800/40 mb-4">
              <div className="flex justify-between items-center mb-2">
                <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Refer & Earn</h4>
                <span className="text-[11px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-bold">+{profile.referral.rewardPerInvite} ETB / Friend</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center my-3">
                <div className="p-2 rounded-lg bg-zinc-800/60">
                  <span className="text-xs text-zinc-400 block">Invited</span>
                  <span className="text-base font-bold text-white">{profile.referral.inviteCount}</span>
                </div>
                <div className="p-2 rounded-lg bg-zinc-800/60">
                  <span className="text-xs text-zinc-400 block">Total Bonus</span>
                  <span className="text-base font-bold text-emerald-400">+{profile.referral.totalBonusEarned} ETB</span>
                </div>
              </div>

              <div className="flex gap-2">
                <button onClick={handleCopy} className="flex-1 py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold rounded-lg border border-zinc-700 transition">
                  {copied ? '✓ Copied' : '📋 Copy Link'}
                </button>
                <button onClick={handleShare} className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold rounded-lg transition">
                  ✈️ Share
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};