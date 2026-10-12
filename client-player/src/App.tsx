// client-player/src/App.tsx
import { useState, useEffect, useRef } from 'react';
import { 
  Wallet, 
  Clock, 
  Coins, 
  Search, 
  Volume2, 
  VolumeX, 
  Wifi, 
  WifiOff 
} from 'lucide-react';
import { useTelegramAuth } from './hooks/useTelegramAuth';
import { WalletDrawer } from './components/WalletDrawer';

const API_BASE = 'https://hagere-bingo-server.onrender.com';
const WS_URL = 'wss://hagere-bingo-server.onrender.com';

export default function App() {
  const { user, loading: authLoading } = useTelegramAuth();

  const [balance, setBalance] = useState(0);
  const [totalPot, setTotalPot] = useState(0);
  const [lobbyTime, setLobbyTime] = useState(60);
  const [cardPrice, setCardPrice] = useState(10);
  const [gameStatus, setGameStatus] = useState<'LOBBY' | 'PLAYING' | 'ENDED'>('LOBBY');
  const [selectedCards, setSelectedCards] = useState<number[]>([]);
  const [searchCard, setSearchCard] = useState('');
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isConnected, setIsConnected] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;

    function connect() {
      const ws = new WebSocket(WS_URL);
      socketRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        // Authenticate with user details
        ws.send(
          JSON.stringify({
            type: 'AUTH',
            data: {
              userId: user.id,
              username: user.username,
              first_name: user.first_name,
            },
          })
        );

        // Ping every 10s to keep connection alive in Telegram
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING' }));
          }
        }, 10000);
      };

      ws.onmessage = (event) => {
        try {
          const { type, data } = JSON.parse(event.data);

          if (type === 'ROOM_STATE') {
            setGameStatus(data.status);
            setLobbyTime(data.remainingTime);
            setCardPrice(data.cardPrice);
            setTotalPot(data.totalPool);
            setSelectedCards(data.selectedCards || []);
            setBalance(data.balance ?? 0);
          }

          if (type === 'ROOM_CONFIG_UPDATED') {
            setCardPrice(data.cardPrice);
            setLobbyTime(data.remainingTime);
          }

          if (type === 'TIMER_TICK') {
            setLobbyTime(data.remainingTime);
            setGameStatus(data.status);
          }

          if (type === 'CARD_SELECTION_UPDATED') {
            setSelectedCards(data.selectedCards || []);
            setBalance(data.balance);
            setTotalPot(data.totalPool);
          }

          if (type === 'POOL_UPDATED') {
            setTotalPot(data.totalPool);
          }

          if (type === 'BALANCE_UPDATED') {
            setBalance(data.balance);
          }

          if (type === 'ROOM_RESET') {
            setSelectedCards([]);
            setGameStatus('LOBBY');
            setLobbyTime(data.remainingTime);
            setCardPrice(data.cardPrice);
          }

          if (type === 'ERROR') {
            alert(data.message || 'Action error');
          }
        } catch (e) {
          console.error('Socket message parse error:', e);
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        // Reconnect immediately after 2.5 seconds
        setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (socketRef.current) socketRef.current.close();
    };
  }, [authLoading, user]);

  const handleCardClick = (cardId: number) => {
    if (gameStatus !== 'LOBBY') {
      alert('Cards can only be selected during Lobby countdown.');
      return;
    }

    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      alert('Connecting to game server...');
      return;
    }

    socketRef.current.send(
      JSON.stringify({
        type: 'SELECT_CARD',
        data: { cardId },
      })
    );
  };

  const handleDeposit = async (amount: number, methodId: string, transactionId: string) => {
    if (!user) return;
    await fetch(`${API_BASE}/api/wallet/deposit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        username: user.username,
        amount,
        paymentMethod: methodId,
        transactionRef: transactionId,
      }),
    });
  };

  const handleWithdraw = async (amount: number, methodId: string, accountDetails: string) => {
    if (!user) return;
    await fetch(`${API_BASE}/api/wallet/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        username: user.username,
        amount,
        paymentMethod: methodId,
        accountDetails,
      }),
    });
  };

  const allCards = Array.from({ length: 600 }, (_, i) => i + 1);
  const filteredCards = searchCard
    ? allCards.filter((c) => c.toString().includes(searchCard))
    : allCards;

  return (
    <div className="min-h-screen bg-[#0B0F15] text-white flex flex-col font-sans select-none">
      {/* HEADER */}
      <div className="bg-[#101622] border-b border-[#1E293B] px-3.5 py-2.5 flex justify-between items-center sticky top-0 z-20">
        <div>
          <div className="flex items-center space-x-1.5">
            <h1 className="text-sm font-black text-amber-400 tracking-wider">GOJJO BINGO</h1>
            {isConnected ? (
              <Wifi className="w-3 h-3 text-emerald-400" />
            ) : (
              <WifiOff className="w-3 h-3 text-red-500 animate-pulse" />
            )}
          </div>
          <p className="text-[10px] text-gray-400 font-mono">
            {user ? user.username : 'Authenticating...'}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-1.5 rounded-lg bg-[#182234] text-gray-400 hover:text-white"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => setIsWalletOpen(true)}
            className="flex items-center space-x-1 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-black font-black text-xs rounded-xl shadow-lg shadow-emerald-500/20 active:scale-95 transition"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>{balance.toFixed(2)} ETB</span>
          </button>
        </div>
      </div>

      {/* BANNER STATS */}
      <div className="grid grid-cols-2 gap-2 p-2.5 bg-[#0E131C] border-b border-[#1A2333]">
        <div className="bg-[#141C2B] p-2 rounded-xl border border-[#1E293B] flex items-center space-x-2">
          <Clock className="w-4 h-4 text-blue-400 shrink-0" />
          <div>
            <p className="text-[9px] text-gray-400 font-bold uppercase">Lobby Countdown</p>
            <p className="text-sm font-black text-white font-mono">
              00:{lobbyTime < 10 ? `0${lobbyTime}` : lobbyTime}
            </p>
          </div>
        </div>

        <div className="bg-[#141C2B] p-2 rounded-xl border border-[#1E293B] flex items-center space-x-2">
          <Coins className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <p className="text-[9px] text-gray-400 font-bold uppercase">Total Pot</p>
            <p className="text-sm font-black text-amber-400 font-mono">{totalPot.toFixed(2)} ETB</p>
          </div>
        </div>
      </div>

      {/* CONTROLS */}
      <div className="p-2.5 bg-[#0B0F15] flex flex-col space-y-2">
        <div className="flex justify-between items-center text-xs">
          <div>
            <span className="font-bold text-gray-300">Pick Cards (1 - 600)</span>
            <p className="text-[10px] text-gray-500">Stake: {cardPrice} ETB / card</p>
          </div>
          <span className="text-amber-400 font-bold font-mono">
            Selected: {selectedCards.length} ({selectedCards.length * cardPrice} ETB)
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search card number..."
            value={searchCard}
            onChange={(e) => setSearchCard(e.target.value)}
            className="w-full bg-[#141C2B] border border-[#1E293B] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-500 font-mono"
          />
        </div>
      </div>

      {/* CARDS LIST */}
      <div className="flex-1 p-2.5 overflow-y-auto">
        <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-1.5 pb-8">
          {filteredCards.map((num) => {
            const isSelected = selectedCards.includes(num);
            return (
              <button
                key={num}
                onClick={() => handleCardClick(num)}
                className={`py-3 rounded-xl font-bold font-mono text-xs transition flex items-center justify-center border active:scale-95 ${
                  isSelected
                    ? 'bg-amber-500 text-black border-amber-400 shadow-md shadow-amber-500/30'
                    : 'bg-[#141C2B] text-gray-300 border-[#1E293B] hover:border-gray-500'
                }`}
              >
                #{num}
              </button>
            );
          })}
        </div>
      </div>

      {/* WALLET DRAWER */}
      <WalletDrawer
        isOpen={isWalletOpen}
        onClose={() => setIsWalletOpen(false)}
        balance={balance}
        onDeposit={handleDeposit}
        onWithdraw={handleWithdraw}
      />
    </div>
  );
}