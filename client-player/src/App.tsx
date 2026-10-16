import { useEffect, useState, useRef, Component } from 'react';
import { Crown } from 'lucide-react';
import { LobbyView } from './components/LobbyView';
import { LiveGameView } from './components/LivegameView';
import { TopHeader } from './components/TopHeader';
import { WalletDrawer } from './components/WalletDrawer';

const WebApp = (window as any).Telegram?.WebApp;

class ErrorBoundary extends Component<any, any> {
  constructor(props: any) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error: any) { return { hasError: true, error }; }
  render() {
    if (this.state.hasError) return <div className="p-6 bg-[#0A0D14] text-white min-h-screen text-xs"><p className="text-red-500 font-bold">Render Error Prevented.</p></div>;
    return this.props.children;
  }
}

const generateBingoGrid = (cardId: number) => {
  let seed = cardId * 12345;
  const random = () => { const x = Math.sin(seed++) * 10000; return x - Math.floor(x); };
  const getCol = (min: number, max: number) => {
    const nums: number[] = [];
    const available = Array.from({length: max - min + 1}, (_, i) => min + i);
    for(let i=0; i<5; i++) nums.push(available.splice(Math.floor(random() * available.length), 1)[0]);
    return nums;
  };
  const grid = [];
  const b = getCol(1, 15), i = getCol(16, 30), n = getCol(31, 45), g = getCol(46, 60), o = getCol(61, 75);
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
  
  // FIX: Tracks the deducted Net Prize Pool instead of the raw total pot
  const [prizePool, setPrizePool] = useState(0); 
  
  const [selectedCards, setSelectedCards] = useState<number[]>([]);
  const [takenCards, setTakenCards] = useState<number[]>([]);
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  const [winnerInfo, setWinnerInfo] = useState<{winnerName: string, winAmount: number, winningCards: number[]} | null>(null);
  
  const [balance, setBalance] = useState(0);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [walletTab, setWalletTab] = useState<'DEPOSIT' | 'WITHDRAW'>('DEPOSIT');
  
  // FIX: Fetches dynamic payment methods from Admin
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);

  const pingIntervalRef = useRef<number | null>(null);
  const cardGridsRef = useRef<Record<number, number[][]>>({});

  useEffect(() => {
    fetch('https://hagere-bingo-server.onrender.com/api/payment-methods')
      .then(r => r.json())
      .then(d => setPaymentMethods(d.accounts || []))
      .catch(e => console.error(e));
  }, []);

  useEffect(() => {
    const unlockAudio = () => {
      const audioEl = document.getElementById('global-audio-player') as HTMLAudioElement;
      if (audioEl) { audioEl.play().then(() => audioEl.pause()).catch(() => {}); }
      if ('speechSynthesis' in window) {
        const silentMsg = new SpeechSynthesisUtterance('');
        silentMsg.volume = 0;
        window.speechSynthesis.speak(silentMsg);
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
      try { WebApp.ready(); WebApp.expand(); if (WebApp.initDataUnsafe?.user) u = WebApp.initDataUnsafe.user; } catch (e) {}
    }
    const validName = u.username || u.first_name || 'Player';
    setUser({ ...u, username: validName, display_name: validName });
  }, []);

  // AUDIO FIX: Forcefully cancels any previous speech before saying BINGO
  useEffect(() => {
    if (gameStatus === 'ENDED') {
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          setTimeout(() => {
             const msg = new SpeechSynthesisUtterance("BINGO! We have a winner!");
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
    let socket: WebSocket; let isMounted = true;
    const connect = () => {
      if (!isMounted) return;
      socket = new WebSocket('wss://hagere-bingo-server.onrender.com');

      socket.onopen = () => {
        setIsConnected(true);
        socket.send(JSON.stringify({ type: 'AUTH', data: { userId: user.id, username: user.display_name, first_name: user.first_name } }));
        pingIntervalRef.current = window.setInterval(() => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'PING' })); }, 10000);
      };

      socket.onmessage = (event) => {
        try {
          const { type, data } = JSON.parse(event.data);
          if (type === 'ROOM_STATE') {
            setGameStatus(data.status || 'LOBBY'); setLobbyTime(data.remainingTime || 0); setCardPrice(data.cardPrice || 10); 
            setPrizePool(data.prizePool || 0);
            setSelectedCards(Array.isArray(data.selectedCards) ? data.selectedCards : []); setTakenCards(Array.isArray(data.takenCards) ? data.takenCards : []);
            setDrawnNumbers(Array.isArray(data.drawnNumbers) ? data.drawnNumbers : []); setBalance(data.balance || 0);
          } else if (type === 'ROOM_CONFIG_UPDATED') {
            setCardPrice(data.cardPrice || 10); setLobbyTime(data.remainingTime || 0);
          } else if (type === 'CARD_SELECTION_UPDATED') {
            setSelectedCards(Array.isArray(data.selectedCards) ? data.selectedCards : []); setBalance(data.balance || 0);
            setPrizePool(data.prizePool || 0); setTakenCards(Array.isArray(data.takenCards) ? data.takenCards : []);
          } else if (type === 'TIMER_TICK') {
            setLobbyTime(data.remainingTime || 0); setGameStatus(data.status || 'LOBBY');
          } else if (type === 'GAME_STARTED') {
            setGameStatus('PLAYING'); setPrizePool(data.prizePool || 0); setDrawnNumbers(Array.isArray(data.drawnNumbers) ? data.drawnNumbers : []);
          } else if (type === 'NUMBER_DRAWN') {
            setDrawnNumbers(Array.isArray(data.drawnNumbers) ? data.drawnNumbers : []);
          } else if (type === 'POOL_UPDATED') {
            setPrizePool(data.prizePool || 0); setTakenCards(Array.isArray(data.takenCards) ? data.takenCards : []);
          } else if (type === 'GAME_OVER') {
            setGameStatus('ENDED'); setWinnerInfo(data);
          } else if (type === 'ROOM_RESET') {
            if (data.hardReset) { setSelectedCards([]); setTakenCards([]); cardGridsRef.current = {}; }
            setGameStatus('LOBBY'); setWinnerInfo(null); setPrizePool(0); setLobbyTime(data.remainingTime || 60); setDrawnNumbers([]);
          } else if (type === 'BALANCE_UPDATED') {
            setBalance(data.balance || 0);
          } else if (type === 'ERROR') { alert(data.message); }
        } catch (err) {}
      };

      socket.onclose = () => { setIsConnected(false); if (pingIntervalRef.current) clearInterval(pingIntervalRef.current); if (isMounted) setTimeout(connect, 2000); };
      setWs(socket);
    };

    connect();
    return () => { isMounted = false; if (pingIntervalRef.current) clearInterval(pingIntervalRef.current); if (socket) socket.close(); };
  }, [user]);

  const handleSelectCard = (cardId: number) => {
    if (!selectedCards.includes(cardId) && selectedCards.length >= 4) return alert("Maximum 4 cards allowed per player!");
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'SELECT_CARD', data: { cardId } }));
  };

  const handleBingoWin = (cardIds: number[]) => {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'CLAIM_BINGO', data: { cardIds } }));
  };

  const openWalletDirectly = (tab: 'DEPOSIT' | 'WITHDRAW') => {
    setWalletTab(tab);
    setIsWalletOpen(true);
  };

  const handleDeposit = async (amount: number, methodId: string, transactionId: string, screenshotBase64?: string) => {
    if (!user) return;
    await fetch('https://hagere-bingo-server.onrender.com/api/wallet/deposit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: user.id, username: user.display_name, amount, paymentMethod: methodId, transactionRef: transactionId, screenshot: screenshotBase64 }) });
    alert("Deposit request sent to admin!");
  };

  const handleWithdraw = async (amount: number, methodId: string, accountDetails: string) => {
    if (!user) return;
    await fetch('https://hagere-bingo-server.onrender.com/api/wallet/withdraw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: user.id, username: user.display_name, amount, paymentMethod: methodId, accountDetails }) });
    alert("Withdrawal request sent to admin!");
  };

  return (
    <ErrorBoundary>
      <audio id="global-audio-player" className="hidden" preload="auto" />

      <div className="bg-[#0A0D14] min-h-screen text-white font-sans pb-20 relative">
        <TopHeader 
           isConnected={isConnected} balance={balance} 
           user={{ ...user, username: user?.display_name || 'Player' }} 
           onOpenWallet={() => openWalletDirectly('DEPOSIT')} 
           onDeposit={() => openWalletDirectly('DEPOSIT')} 
           onAddFunds={() => openWalletDirectly('DEPOSIT')} 
        />
        
        {gameStatus === 'ENDED' && winnerInfo && (
          <div className="absolute inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
            <Crown className="w-24 h-24 text-amber-500 mb-4 animate-bounce" />
            <h1 className="text-5xl font-black text-white mb-2">BINGO!</h1>
            <p className="text-xl text-emerald-400 font-bold mb-2">{winnerInfo.winnerName} won the game!</p>
            {winnerInfo.winningCards && winnerInfo.winningCards.length > 0 && (
              <p className="text-sm text-amber-400 font-mono mb-6">Winning Card(s): {winnerInfo.winningCards.map(c => `#${c}`).join(', ')}</p>
            )}
            <div className="bg-[#182132] border border-amber-500/50 p-6 rounded-2xl shadow-xl shadow-amber-500/20">
               <p className="text-xs text-amber-500 font-bold uppercase tracking-widest mb-2">Prize Won</p>
               <p className="text-4xl font-black text-amber-400">{winnerInfo.winAmount.toFixed(2)} ETB</p>
            </div>
            <p className="mt-8 text-gray-500 animate-pulse text-xs">Restarting room...</p>
          </div>
        )}

        {gameStatus === 'LOBBY' ? (
          <LobbyView 
            currentUserId={user?.id || 0} timeRemaining={lobbyTime || 0} roomStatus={gameStatus as any} 
            totalPool={prizePool} // UI now strictly shows the Net Prize
            stakeAmount={cardPrice || 10} selectedCardIds={selectedCards || []}
            lockedCards={(takenCards || []).map(id => ({ cardId: id, userId: 0, username: 'Taken' }))}
            walletBalance={balance || 0} onOpenWallet={openWalletDirectly} onToggleCard={handleSelectCard}
          />
        ) : (
          <LiveGameView 
            drawnNumbers={drawnNumbers || []} lastBall={drawnNumbers.length > 0 ? drawnNumbers[drawnNumbers.length - 1] : null}
            myCards={(selectedCards || []).map(id => {
              if (!cardGridsRef.current[id]) cardGridsRef.current[id] = generateBingoGrid(id);
              return { cardId: id, grid: cardGridsRef.current[id] };
            })}
            onBingoWin={handleBingoWin}
          />
        )}

        <WalletDrawer 
           isOpen={isWalletOpen} onClose={() => setIsWalletOpen(false)} balance={balance} 
           onDeposit={handleDeposit} onWithdraw={handleWithdraw} initialTab={walletTab} 
           paymentMethods={paymentMethods} // Passes the Admin's methods down
        />
      </div>
    </ErrorBoundary>
  );
}