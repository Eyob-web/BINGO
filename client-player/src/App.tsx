import { useEffect, useState, useRef, Component } from 'react';
import { Crown, Trophy, Lock, ArrowLeft, Calendar } from 'lucide-react';
import { LobbyView } from './components/LobbyView';
import { LiveGameView } from './components/LivegameView';
import { TopHeader } from './components/TopHeader';
import { WalletDrawer } from './components/WalletDrawer';
import { BottomNav, type NavTab } from './components/BottomNav';
import { ProfileModal } from './components/ProfileModal';

const WebApp = (window as any).Telegram?.WebApp;

const IS_LOCAL =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

// Replace with your actual Railway URL when live
const API_BASE = IS_LOCAL
  ? 'http://localhost:4000'
  : 'https://sincere-analysis-production-72a665dc.up.railway.app';

const WS_BASE = IS_LOCAL
  ? 'ws://localhost:4000'
  : 'wss://sincere-analysis-production-72a665dc.up.railway.app';
  
class ErrorBoundary extends Component<any, any> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 bg-[#0A0D14] text-white min-h-screen text-xs">
          <p className="text-red-500 font-bold">Render Error Prevented.</p>
        </div>
      );
    }
    return this.props.children;
  }
}

const generateBingoGrid = (cardId: number) => {
  let seed = cardId * 12345;
  const random = () => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };
  const getCol = (min: number, max: number) => {
    const nums: number[] = [];
    const available = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    for (let i = 0; i < 5; i++) {
      nums.push(available.splice(Math.floor(random() * available.length), 1)[0]);
    }
    return nums;
  };
  const grid = [];
  const b = getCol(1, 15),
    i = getCol(16, 30),
    n = getCol(31, 45),
    g = getCol(46, 60),
    o = getCol(61, 75);
  n[2] = 0;
  for (let r = 0; r < 5; r++) grid.push([b[r], i[r], n[r], g[r], o[r]]);
  return grid;
};

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const [gameStatus, setGameStatus] = useState<'LOBBY' | 'PLAYING' | 'ENDED'>('LOBBY');
  const [lobbyTime, setLobbyTime] = useState(60);
  const [cardPrice, setCardPrice] = useState(10);
  const [prizePool, setPrizePool] = useState(0);

  const [selectedCards, setSelectedCards] = useState<number[]>([]);
  const [takenCards, setTakenCards] = useState<any[]>([]);
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  const [winnerInfo, setWinnerInfo] = useState<{
    winnerName: string;
    winAmount: number;
    winningCards: number[];
  } | null>(null);

  const [balance, setBalance] = useState(0);
  const [bonusBalance, setBonusBalance] = useState(0);
  const [activeWallet, setActiveWallet] = useState<'MAIN' | 'BONUS'>('MAIN');
  const [accountLocked, setAccountLocked] = useState(false);

  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [walletTab, setWalletTab] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [minDeposit, setMinDeposit] = useState<number>(50);
  const [minWithdrawal, setMinWithdrawal] = useState<number>(100);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [nextResetAt, setNextResetAt] = useState<number | null>(null);

  const pingIntervalRef = useRef<number | null>(null);
  const cardGridsRef = useRef<Record<number, number[][]>>({});

  useEffect(() => {
    fetch(`${API_BASE}/api/payment-methods`)
      .then(r => r.json())
      .then(d => {
        setPaymentMethods(d.accounts || []);
        if (d.minDeposit !== undefined) setMinDeposit(Number(d.minDeposit));
        if (d.minWithdrawal !== undefined) setMinWithdrawal(Number(d.minWithdrawal));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user && user.id) {
      fetch(`${API_BASE}/api/user/profile/${user.id}`)
        .then(res => res.json())
        .then(data => {
          setBalance(Number(data.mainBalance) || 0);
          setBonusBalance(Number(data.bonusBalance) || 0);
          setAccountLocked(Boolean(data.accountLocked));
        })
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    const unlockAudio = () => {
      try {
        const dummyAudio = new Audio(
          'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'
        );
        dummyAudio.play().then(() => dummyAudio.pause()).catch(() => {});
      } catch (e) {}

      if ('speechSynthesis' in window) {
        try {
          const silentMsg = new SpeechSynthesisUtterance('');
          silentMsg.volume = 0;
          window.speechSynthesis.speak(silentMsg);
        } catch (e) {}
      }
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };

    document.addEventListener('click', unlockAudio);
    document.addEventListener('touchstart', unlockAudio);
    return () => {
      document.removeEventListener('click', unlockAudio);
      document.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  useEffect(() => {
    let u: any = { id: 'Demo_' + Math.floor(Math.random() * 1000), first_name: 'Player' };
    if (WebApp) {
      try {
        WebApp.ready();
        WebApp.expand();
        if (WebApp.initDataUnsafe?.user) u = WebApp.initDataUnsafe.user;
      } catch (e) {}
    }
    const validName = u.username || u.first_name || 'Player';
    setUser({ ...u, username: validName, display_name: validName });
  }, []);

  useEffect(() => {
    if (gameStatus === 'ENDED') {
      try {
        const winAudio = new Audio('/audio/win.mp3');
        winAudio.play().catch(() => {});
      } catch (e) {}

      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          setTimeout(() => {
            const msg = new SpeechSynthesisUtterance('BINGO! We have a winner!');
            msg.lang = 'en-US';
            msg.rate = 0.9;
            msg.volume = 1;
            window.speechSynthesis.speak(msg);
          }, 100);
        }
      } catch (e) {}
    }
  }, [gameStatus]);

  useEffect(() => {
    if (!user) return;
    let socket: WebSocket;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      socket = new WebSocket(WS_BASE);

      socket.onopen = () => {
        setIsConnected(true);
        socket.send(
          JSON.stringify({
            type: 'AUTH',
            data: { userId: user.id, username: user.display_name, first_name: user.first_name }
          })
        );
        pingIntervalRef.current = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'PING' }));
        }, 10000);
      };

      socket.onmessage = event => {
        try {
          const { type, data } = JSON.parse(event.data);

          if (type === 'ROOM_STATE') {
            setGameStatus(data.status || 'LOBBY');
            setLobbyTime(data.remainingTime || 0);
            setCardPrice(data.cardPrice || 10);
            setPrizePool(data.totalPool || data.prizePool || 0);
            if (data.selectedCards) setSelectedCards(data.selectedCards);
            if (data.takenCards) setTakenCards(data.takenCards);
            setDrawnNumbers(Array.isArray(data.drawnNumbers) ? data.drawnNumbers : []);
            if (data.balance !== undefined) setBalance(Number(data.balance));
            if (data.bonusBalance !== undefined) setBonusBalance(Number(data.bonusBalance));
            if (data.accountLocked !== undefined) setAccountLocked(Boolean(data.accountLocked));
          } else if (type === 'ROOM_CONFIG_UPDATED') {
            setCardPrice(data.cardPrice || 10);
            setLobbyTime(data.remainingTime || 0);
            if (data.totalPool !== undefined) setPrizePool(data.totalPool);
          } else if (type === 'LOBBY_TICK' || type === 'TIMER_TICK') {
            setLobbyTime(data.remainingTime || 0);
            setGameStatus(data.status || 'LOBBY');
          } else if (type === 'POOL_UPDATED') {
            if (data.takenCards) setTakenCards(data.takenCards);
            if (data.totalPool !== undefined) setPrizePool(data.totalPool);
            if (data.prizePool !== undefined) setPrizePool(data.prizePool);
          } else if (type === 'CARD_SELECTION_UPDATED') {
            setSelectedCards(data.selectedCards || []);
            if (data.takenCards) setTakenCards(data.takenCards);
            if (data.totalPool !== undefined) setPrizePool(data.totalPool);
            if (data.balance !== undefined) setBalance(Number(data.balance));
            if (data.mainBalance !== undefined) setBalance(Number(data.mainBalance));
            if (data.bonusBalance !== undefined) setBonusBalance(Number(data.bonusBalance));
            if (data.switchedWallet && data.activeWallet) {
              setActiveWallet(data.activeWallet);
            }
          } else if (type === 'CARD_PURCHASED') {
            if (data.mainBalance !== undefined) setBalance(Number(data.mainBalance));
            if (data.bonusBalance !== undefined) setBonusBalance(Number(data.bonusBalance));
            if (data.switchedWallet && data.activeWallet) {
              setActiveWallet(data.activeWallet);
            }
          } else if (type === 'CARD_REFUNDED') {
            if (data.mainBalance !== undefined) setBalance(Number(data.mainBalance));
            if (data.bonusBalance !== undefined) setBonusBalance(Number(data.bonusBalance));
          } else if (type === 'GAME_STARTED') {
            setGameStatus('PLAYING');
            setIsWalletOpen(false);
            setIsProfileOpen(false);
            setIsLeaderboardOpen(false);
            setPrizePool(data.totalPool || data.prizePool || 0);
            setDrawnNumbers(Array.isArray(data.drawnNumbers) ? data.drawnNumbers : []);
          } else if (type === 'NUMBER_DRAWN') {
            setDrawnNumbers(data.drawnNumbers || []);
          } else if (type === 'GAME_OVER') {
            setGameStatus('ENDED');
            setWinnerInfo(data);
          } else if (type === 'ROOM_RESET') {
            if (data.hardReset) {
              setSelectedCards([]);
              setTakenCards([]);
              cardGridsRef.current = {};
            }
            setGameStatus('LOBBY');
            setWinnerInfo(null);
            setPrizePool(data.totalPool || 0);
            setLobbyTime(data.remainingTime || 60);
            setDrawnNumbers([]);
          } else if (type === 'BALANCE_UPDATED') {
            if (data.balance !== undefined) setBalance(Number(data.balance));
            if (data.mainBalance !== undefined) setBalance(Number(data.mainBalance));
            if (data.bonusBalance !== undefined) setBonusBalance(Number(data.bonusBalance));
            if (data.accountLocked !== undefined) setAccountLocked(Boolean(data.accountLocked));
          } else if (type === 'WELCOME_BONUS_AWARDED') {
            if (data.bonusBalance !== undefined) setBonusBalance(Number(data.bonusBalance));
            alert(data.message || `🎁 Welcome Bonus! +${data.amount} ETB added to your Bonus Wallet.`);
          } else if (type === 'WAGERING_UNLOCKED') {
            alert(`🎊 WAGERING COMPLETE! 🎊\n\n${data.message}`);
            if (data.newMainBalance !== undefined) setBalance(Number(data.newMainBalance));
            if (data.newBonusBalance !== undefined) setBonusBalance(Number(data.newBonusBalance));
          } else if (type === 'ERROR') {
            alert(data.message);
          }
        } catch (err) {}
      };

      socket.onclose = () => {
        setIsConnected(false);
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        if (isMounted) setTimeout(connect, 2000);
      };
      setWs(socket);
    };

    connect();
    return () => {
      isMounted = false;
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (socket) socket.close();
    };
  }, [user]);

  const handleSelectCard = (cardId: number) => {
    const cid = Number(cardId);
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    if (selectedCards.includes(cid)) {
      ws.send(JSON.stringify({ type: 'SELECT_CARD', data: { cardId: cid, walletType: activeWallet } }));
      return;
    }

    const numTaken = takenCards.map(c => (typeof c === 'object' ? Number(c.cardId) : Number(c)));
    if (numTaken.includes(cid)) return;

    if (selectedCards.length >= 4) return alert('Maximum 4 cards allowed per player!');

    ws.send(JSON.stringify({ type: 'SELECT_CARD', data: { cardId: cid, walletType: activeWallet } }));
  };

  const handleBingoWin = (cardIds: number[]) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'CLAIM_BINGO', data: { cardIds } }));
    }
  };

  const openWalletDirectly = (tab: 'DEPOSIT' | 'WITHDRAW') => {
    setIsProfileOpen(false);
    setIsLeaderboardOpen(false);
    setWalletTab(tab);
    setIsWalletOpen(true);
  };

  const openLeaderboard = async () => {
    setIsProfileOpen(false);
    setIsWalletOpen(false);
    setIsLeaderboardOpen(true);
    setLeaderboardLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/leaderboard`).then(r => r.json());
      setLeaderboard(res.leaderboard || []);
      if (res.nextResetAt) setNextResetAt(Number(res.nextResetAt));
    } catch (e) {
    } finally {
      setLeaderboardLoading(false);
    }
  };

  const handleNavSelect = (tab: NavTab) => {
    if (tab === 'LOBBY') {
      setIsWalletOpen(false);
      setIsProfileOpen(false);
      setIsLeaderboardOpen(false);
    } else if (tab === 'GAME') {
      setIsWalletOpen(false);
      setIsProfileOpen(false);
      setIsLeaderboardOpen(false);
      if (gameStatus === 'LOBBY') {
        alert('The live game starts automatically when the lobby timer reaches 00:00!');
      }
    } else if (tab === 'WALLET') {
      setIsProfileOpen(false);
      setIsLeaderboardOpen(false);
      setWalletTab('DEPOSIT');
      setIsWalletOpen(true);
    } else if (tab === 'PROFILE') {
      setIsWalletOpen(false);
      setIsLeaderboardOpen(false);
      setIsProfileOpen(true);
    }
  };

  const currentNavTab: NavTab = isProfileOpen
    ? 'PROFILE'
    : isWalletOpen
    ? 'WALLET'
    : gameStatus === 'PLAYING'
    ? 'GAME'
    : 'LOBBY';

  const handleDeposit = async (
    amount: number,
    methodId: string,
    transactionId: string,
    screenshotBase64?: string
  ) => {
    if (!user) return;
    const res = await fetch(`${API_BASE}/api/wallet/deposit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        username: user.display_name,
        amount,
        paymentMethod: methodId,
        transactionRef: transactionId,
        screenshot: screenshotBase64
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return alert(data.error || 'Deposit failed.');
    alert('Deposit request sent to admin!');
  };

  const handleWithdraw = async (amount: number, methodId: string, accountDetails: string) => {
    if (!user) return;
    const res = await fetch(`${API_BASE}/api/wallet/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        username: user.display_name,
        amount,
        paymentMethod: methodId,
        accountDetails
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return alert(data.error || 'Withdrawal failed.');
    if (data.balance !== undefined) setBalance(Number(data.balance));
    if (data.accountLocked) setAccountLocked(true);
    alert('Withdrawal request sent to admin! Your balance is locked until approval.');
  };

  const formatResetDate = (ts: number | null) => {
    if (!ts) return 'Every Monday 00:00 EAT';
    return new Date(ts).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  };

  return (
    <ErrorBoundary>
      <div className="bg-black min-h-screen w-full flex justify-center items-start overflow-hidden">
        <div className="w-full max-w-[430px] bg-[#0A0D14] min-h-screen relative text-white font-sans shadow-2xl border-x border-[#1E293B] overflow-x-hidden flex flex-col">
          <TopHeader
            isConnected={isConnected}
            balance={balance}
            user={{ ...user, username: user?.display_name || 'Player' }}
            onDeposit={() => openWalletDirectly('DEPOSIT')}
            onOpenProfile={() => {
              setIsWalletOpen(false);
              setIsLeaderboardOpen(false);
              setIsProfileOpen(true);
            }}
          />

          {/* WATCHABLE BONUS BALANCE + CLEAN WALLET TOGGLE BAR */}
          <div className="px-3 py-2 bg-[#0F1420] border-b border-[#1E293B] flex items-center justify-between gap-2 text-xs">
            <div className="flex flex-col">
              <span className="text-[9px] font-bold uppercase tracking-wider text-purple-400">
                Bonus Balance
              </span>
              <span className="text-sm font-black font-mono text-white leading-tight">
                {bonusBalance.toFixed(2)} <span className="text-[10px] text-gray-400">ETB</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveWallet(prev => (prev === 'MAIN' ? 'BONUS' : 'MAIN'))}
                className={`relative inline-flex items-center rounded-full p-0.5 transition-colors border ${
                  activeWallet === 'BONUS'
                    ? 'bg-purple-500/20 border-purple-500/50'
                    : 'bg-emerald-500/20 border-emerald-500/50'
                }`}
              >
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase transition-all ${
                    activeWallet === 'MAIN' ? 'bg-emerald-500 text-black' : 'text-gray-400'
                  }`}
                >
                  Cash
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase transition-all ${
                    activeWallet === 'BONUS' ? 'bg-purple-500 text-white' : 'text-gray-400'
                  }`}
                >
                  Bonus
                </span>
              </button>

              <button
                onClick={openLeaderboard}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[10px] font-black uppercase active:scale-95 transition-colors ${
                  isLeaderboardOpen
                    ? 'bg-amber-400 text-black border-amber-400'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Top</span>
              </button>
            </div>
          </div>

          {/* ACCOUNT LOCKED NOTICE DURING PENDING WITHDRAWAL */}
          {accountLocked && (
            <div className="mx-3 mt-2 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center gap-2 text-[11px] text-amber-300 font-bold">
              <Lock className="w-4 h-4 shrink-0 text-amber-400" />
              <span>Withdrawal pending: Playing is temporarily locked until admin approval.</span>
            </div>
          )}

          <div className="flex-1 overflow-y-auto pb-24">
            {gameStatus === 'ENDED' && winnerInfo && (
              <div className="absolute inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
                <Crown className="w-24 h-24 text-amber-500 mb-4 animate-bounce" />
                <h1 className="text-5xl font-black text-white mb-2">BINGO!</h1>
                <p className="text-xl text-emerald-400 font-bold mb-2">
                  {winnerInfo.winnerName} won the game!
                </p>
                {winnerInfo.winningCards && winnerInfo.winningCards.length > 0 && (
                  <p className="text-sm text-amber-400 font-mono mb-6">
                    Winning Card(s): {winnerInfo.winningCards.map(c => `#${c}`).join(', ')}
                  </p>
                )}
                <div className="bg-[#182132] border border-amber-500/50 p-6 rounded-2xl shadow-xl shadow-amber-500/20">
                  <p className="text-xs text-amber-500 font-bold uppercase tracking-widest mb-2">
                    Prize Won
                  </p>
                  <p className="text-4xl font-black text-amber-400">
                    {winnerInfo.winAmount.toFixed(2)} ETB
                  </p>
                </div>
                <p className="mt-8 text-gray-500 animate-pulse text-xs">Restarting room...</p>
              </div>
            )}

            {isLeaderboardOpen && gameStatus !== 'PLAYING' ? (
              <div className="px-3 py-4 space-y-4 text-left animate-in fade-in duration-150">
                {/* FULL-PAGE LEADERBOARD HEADER */}
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => setIsLeaderboardOpen(false)}
                    className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-white transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Lobby</span>
                  </button>
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                    Weekly Leaderboard
                  </span>
                </div>

                {/* WEEKLY CYCLE BANNER */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/20 via-[#121824] to-[#121824] border border-amber-500/30 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                      <Trophy className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-white leading-tight">
                        Top Winners
                      </h2>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        Mon – Sun Weekly Ranking
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-amber-400 flex items-center justify-end gap-1">
                      <Calendar className="w-3 h-3" />
                      Resets
                    </span>
                    <span className="text-[11px] font-mono font-bold text-gray-300">
                      {formatResetDate(nextResetAt)}
                    </span>
                  </div>
                </div>

                {leaderboardLoading ? (
                  <div className="py-12 text-center text-gray-400 text-sm animate-pulse">
                    Loading Top Winners...
                  </div>
                ) : leaderboard.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#121824] border border-[#1E293B] text-center space-y-2">
                    <Trophy className="w-8 h-8 text-gray-600 mx-auto" />
                    <p className="text-sm font-bold text-gray-300">No Winners Yet This Week</p>
                    <p className="text-xs text-gray-500">
                      Win a live round to claim the #1 spot on the weekly board!
                    </p>
                  </div>
                ) : (
                  <>
                    {/* TOP 3 PODIUM */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {leaderboard.slice(0, 3).map((entry, idx) => {
                        const isMe = String(entry.userId) === String(user?.id);
                        const badgeStyle =
                          idx === 0
                            ? 'border-amber-400/60 bg-amber-500/10'
                            : idx === 1
                            ? 'border-gray-400/40 bg-gray-400/5'
                            : 'border-amber-700/50 bg-amber-800/10';
                        const rankCircle =
                          idx === 0
                            ? 'bg-amber-400 text-black'
                            : idx === 1
                            ? 'bg-gray-300 text-black'
                            : 'bg-amber-700 text-white';

                        return (
                          <div
                            key={entry.userId || idx}
                            className={`p-3 rounded-2xl border flex flex-col items-center text-center ${badgeStyle}`}
                          >
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black mb-1.5 ${rankCircle}`}
                            >
                              #{idx + 1}
                            </span>
                            <p className="text-xs font-black text-white truncate w-full">
                              {entry.username}
                            </p>
                            {isMe && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 font-bold mt-0.5">
                                You
                              </span>
                            )}
                            <p className="text-[10px] text-gray-400 mt-1">
                              {entry.winsCount} win{entry.winsCount === 1 ? '' : 's'}
                            </p>
                            <p className="text-xs font-black font-mono text-emerald-400 mt-1">
                              {Number(entry.totalWinnings || 0).toFixed(0)} ETB
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* FULL RANKED LIST */}
                    <div className="space-y-2">
                      {leaderboard.map((entry, idx) => {
                        const isMe = String(entry.userId) === String(user?.id);
                        return (
                          <div
                            key={entry.userId || idx}
                            className={`flex items-center justify-between p-3 rounded-xl border ${
                              isMe
                                ? 'bg-emerald-950/25 border-emerald-500/40'
                                : 'bg-[#121824] border-[#1E293B]'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${
                                  idx === 0
                                    ? 'bg-amber-400 text-black'
                                    : idx === 1
                                    ? 'bg-gray-300 text-black'
                                    : idx === 2
                                    ? 'bg-amber-700 text-white'
                                    : 'bg-[#1E293B] text-gray-400'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-bold text-white">{entry.username}</p>
                                  {isMe && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-black">
                                      YOU
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-gray-500">
                                  {entry.winsCount} win{entry.winsCount === 1 ? '' : 's'}
                                </p>
                              </div>
                            </div>
                            <span className="text-xs font-black font-mono text-emerald-400">
                              {Number(entry.totalWinnings || 0).toFixed(2)} ETB
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            ) : isProfileOpen && gameStatus !== 'PLAYING' ? (
              <ProfileModal
                isOpen={isProfileOpen}
                onClose={() => setIsProfileOpen(false)}
                userId={String(user?.id || '')}
                username={user?.display_name || 'Player'}
                apiBase={API_BASE}
              />
            ) : gameStatus === 'LOBBY' ? (
              <LobbyView
                timeRemaining={lobbyTime || 0}
                roomStatus={gameStatus as any}
                totalPool={prizePool}
                stakeAmount={cardPrice || 10}
                selectedCardIds={selectedCards || []}
                takenCards={takenCards}
                walletBalance={activeWallet === 'BONUS' ? bonusBalance : balance}
                otherWalletBalance={activeWallet === 'BONUS' ? balance : bonusBalance}
                onOpenWallet={openWalletDirectly}
                onToggleCard={handleSelectCard}
              />
            ) : (
              <LiveGameView
                drawnNumbers={drawnNumbers || []}
                lastBall={drawnNumbers.length > 0 ? drawnNumbers[drawnNumbers.length - 1] : null}
                myCards={(selectedCards || []).map(id => {
                  if (!cardGridsRef.current[id]) cardGridsRef.current[id] = generateBingoGrid(id);
                  return { cardId: id, grid: cardGridsRef.current[id] };
                })}
                onBingoWin={handleBingoWin}
                totalPool={prizePool}
              />
            )}
          </div>

          {/* BOTTOM NAVIGATION (HIDDEN WHILE PLAYING) */}
          {gameStatus !== 'PLAYING' && (
            <BottomNav currentTab={currentNavTab} onSelectTab={handleNavSelect} />
          )}

          <WalletDrawer
            isOpen={isWalletOpen}
            onClose={() => setIsWalletOpen(false)}
            balance={balance}
            onDeposit={handleDeposit}
            onWithdraw={handleWithdraw}
            initialTab={walletTab}
            paymentMethods={paymentMethods}
            minDeposit={minDeposit}
            minWithdrawal={minWithdrawal}
          />
        </div>
      </div>
    </ErrorBoundary>
  );
}