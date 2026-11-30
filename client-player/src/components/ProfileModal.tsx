import { useState, useEffect } from 'react';
import { ArrowLeft, Lock, Clock, CheckCircle2 } from 'lucide-react';

interface BonusQueueItem {
  id: string;
  amount: number;
  wageringTarget: number;
  wageringProgress: number;
}

interface ProfileData {
  userId: string;
  mainBalance: number;
  bonusBalance: number;
  bonusQueue?: BonusQueueItem[];
  wagering: {
    target: number;
    progress: number;
    remaining: number;
    queuedCount?: number;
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
  apiBase: string;
}

export const ProfileModal = ({
  isOpen,
  onClose,
  userId,
  username = 'Player',
  apiBase
}: ProfileModalProps) => {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (isOpen && userId) {
      setLoading(true);
      fetch(`${apiBase}/api/user/profile/${userId}`)
        .then(res => res.json())
        .then(data => {
          setProfile(data);
          setLoading(false);
        })
        .catch(err => {
          console.error('Failed to load profile:', err);
          setLoading(false);
        });
    }
  }, [isOpen, userId, apiBase]);

  if (!isOpen) return null;

  const botUsername = 'Gojo_Bingo_bot';
  const inviteLink = `https://t.me/${botUsername}?start=ref_${userId}`;
  const bonusQueue = profile?.bonusQueue || [];

  const handleCopy = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyId = () => {
    navigator.clipboard.writeText(String(userId));
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleShare = () => {
    const promoText = `🎰 I'm playing Musika Bingo! 🇪🇹\n\nWin REAL cash playing live multiplayer bingo right here on Telegram. 💸\n\n🎁 Click my link below to get an instant FREE STARTER BONUS and play with me now! 👇`;
    window.open(
      `https://t.me/share/url?url=${encodeURIComponent(inviteLink)}&text=${encodeURIComponent(promoText)}`,
      '_blank'
    );
  };

  return (
    <div className="px-3 py-4 space-y-4 text-left animate-in fade-in duration-150">
      {/* PAGE HEADER */}
      <div className="flex items-center justify-between">
        <button
          onClick={onClose}
          className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Lobby</span>
        </button>
        <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
          My Profile
        </span>
      </div>

      {/* USER CARD */}
      <div className="p-4 rounded-2xl bg-[#121824] border border-[#1E293B] flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-xl font-bold text-emerald-400">
          {username.charAt(0).toUpperCase()}
        </div>
        <div>
          <h3 className="font-bold text-base leading-tight text-white">{username}</h3>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-xs text-gray-400 font-mono">ID: {userId}</p>
            <button
              onClick={handleCopyId}
              className="text-[10px] px-2 py-0.5 rounded bg-[#1E293B] hover:bg-[#2A374E] text-gray-300 font-bold"
            >
              {copiedId ? '✓ Copied' : 'Copy'}
            </button>
          </div>
        </div>
      </div>

      {loading || !profile ? (
        <div className="py-12 text-center text-gray-400 text-sm animate-pulse">
          Loading Profile...
        </div>
      ) : (
        <>
          {/* BALANCES */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#121824] border border-[#1E293B]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Main Balance
              </span>
              <p className="text-xl font-black mt-1 font-mono text-white">
                {profile.mainBalance.toFixed(2)}{' '}
                <span className="text-xs font-normal text-gray-400">ETB</span>
              </p>
              <span className="text-[10px] text-gray-500">Withdrawable</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#121824] border border-purple-500/30">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                Total Bonus 🔒
              </span>
              <p className="text-xl font-black mt-1 font-mono text-white">
                {profile.bonusBalance.toFixed(2)}{' '}
                <span className="text-xs font-normal text-gray-400">ETB</span>
              </p>
              <span className="text-[10px] text-gray-500">
                {bonusQueue.length} bonus{bonusQueue.length === 1 ? '' : 'es'} in wallet
              </span>
            </div>
          </div>

          {/* BONUS QUEUE LIST */}
          <div className="p-4 rounded-2xl bg-[#121824] border border-[#1E293B] space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wider text-amber-400">
                My Bonuses & Wagering
              </h4>
              <span className="text-[10px] font-bold text-gray-400">
                {bonusQueue.length} Total
              </span>
            </div>

            {bonusQueue.length === 0 ? (
              <div className="py-4 text-center rounded-xl bg-[#0A0D14] border border-[#1E293B]">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto mb-1" />
                <p className="text-xs font-bold text-gray-300">No Active Bonuses</p>
                <p className="text-[10px] text-gray-500 mt-0.5">
                  Invite friends or deposit during promos to earn bonus cash.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {bonusQueue.map((item, idx) => {
                  const isActive = idx === 0;
                  const pct =
                    item.wageringTarget > 0
                      ? Math.min(100, Math.round((item.wageringProgress / item.wageringTarget) * 100))
                      : 100;
                  const remaining = Math.max(0, item.wageringTarget - item.wageringProgress);

                  return (
                    <div
                      key={item.id || idx}
                      className={`p-3 rounded-xl border ${
                        isActive
                          ? 'bg-[#0A0D14] border-amber-500/40'
                          : 'bg-[#0A0D14]/60 border-[#1E293B]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black font-mono text-white">
                            {Number(item.amount).toFixed(2)} ETB
                          </span>
                          {isActive ? (
                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-black uppercase">
                              Active
                            </span>
                          ) : (
                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold uppercase flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              Queued #{idx}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-bold text-amber-400 font-mono">
                          {isActive ? `${pct}%` : <Lock className="w-3.5 h-3.5 text-gray-500" />}
                        </span>
                      </div>

                      {isActive ? (
                        <>
                          <div className="w-full bg-[#1E293B] h-1.5 rounded-full overflow-hidden mb-1.5">
                            <div
                              className="bg-amber-400 h-full transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[10px] text-gray-400 font-mono">
                            <span>Wagered: {Number(item.wageringProgress).toFixed(0)} ETB</span>
                            <span>Target: {Number(item.wageringTarget).toFixed(0)} ETB</span>
                          </div>
                          <p className="text-[10px] text-gray-500 mt-1">
                            Play {remaining.toFixed(0)} ETB more to unlock to Cash.
                          </p>
                        </>
                      ) : (
                        <p className="text-[10px] text-gray-500">
                          Starts fresh at 0 / {Number(item.wageringTarget).toFixed(0)} ETB once the active bonus finishes.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* REFER & EARN */}
          <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-800/40">
            <div className="flex justify-between items-center mb-2">
              <h4 className="text-xs font-black text-emerald-400 uppercase tracking-wider">
                Refer & Earn
              </h4>
              <span className="text-[11px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-bold">
                +{profile.referral.rewardPerInvite} ETB / Friend
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center my-3">
              <div className="p-2.5 rounded-xl bg-[#0A0D14] border border-[#1E293B]">
                <span className="text-[10px] text-gray-400 uppercase font-bold block">Invited</span>
                <span className="text-base font-black text-white">
                  {profile.referral.inviteCount}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#0A0D14] border border-[#1E293B]">
                <span className="text-[10px] text-gray-400 uppercase font-bold block">Total Bonus</span>
                <span className="text-base font-black text-emerald-400 font-mono">
                  +{profile.referral.totalBonusEarned} ETB
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleCopy}
                className="flex-1 py-2.5 px-3 bg-[#121824] hover:bg-[#1E293B] text-xs font-bold rounded-xl border border-[#222E44] transition"
              >
                {copied ? '✓ Copied' : '📋 Copy Link'}
              </button>
              <button
                onClick={handleShare}
                className="flex-1 py-2.5 px-3 bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black rounded-xl transition"
              >
                ✈️ Share
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};