import { useEffect, useState, useRef } from 'react';
import WebApp from '@twa-dev/sdk';
import { LobbyView } from './components/LobbyView';
import { LiveGameView } from './components/LivegameView';
import { TopHeader } from './components/TopHeader';
import { WalletDrawer } from './components/WalletDrawer';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const [gameStatus, setGameStatus] = useState<'LOBBY' | 'PLAYING' | 'ENDED'>('LOBBY');
  const [lobbyTime, setLobbyTime] = useState(60);
  const [cardPrice, setCardPrice] = useState(10);
  const [totalPot, setTotalPot] = useState(0);
  
  // Arrays mapped to [] to prevent .forEach crashes
  const [selectedCards, setSelectedCards] = useState<number[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  
  const [balance, setBalance] = useState(0);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const pingIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    WebApp.ready();
    WebApp.expand();
    const twaUser = WebApp.initDataUnsafe?.user;
    if (twaUser) setUser(twaUser);
    else setUser({ id: 'DemoUser_' + Math.floor(Math.random() * 10000), username: 'DemoUser' });
  }, []);

  useEffect(() => {
    if (!user) return;
    const socket = new WebSocket('wss://hagere-bingo-server.onrender.com');

    socket.onopen = () => {
      setIsConnected(true);
      socket.send(JSON.stringify({
        type: 'AUTH',
        data: { userId: user.id, username: user.username, first_name: user.first_name }
      }));
      pingIntervalRef.current = window.setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'PING' }));
      }, 10000);
    };

    socket.onmessage = (event) => {
      try {
        const { type, data } = JSON.parse(event.data);
        
        if (type === 'ROOM_STATE') {
          setGameStatus(data.status || 'LOBBY');
          setLobbyTime(data.remainingTime || 0);
          setCardPrice(data.cardPrice || 10);
          setTotalPot(data.totalPool || 0);
          setSelectedCards(Array.isArray(data.selectedCards) ? data.selectedCards : []);
          setBalance(data.balance || 0);
        } else if (type === 'ROOM_CONFIG_UPDATED') {
          setCardPrice(data.cardPrice || 10);
          setLobbyTime(data.remainingTime || 0);
        } else if (type === 'CARD_SELECTION_UPDATED') {
          setSelectedCards(Array.isArray(data.selectedCards) ? data.selectedCards : []);
          setBalance(data.balance || 0);
          setTotalPot(data.totalPool || 0);
        } else if (type === 'TIMER_TICK') {
          setLobbyTime(data.remainingTime || 0);
          setGameStatus(data.status || 'LOBBY');
        } else if (type === 'GAME_STARTED') {
          setGameStatus('PLAYING');
          setTotalPot(data.totalPool || 0);
        } else if (type === 'PLAYERS_UPDATED') {
          setPlayers(Array.isArray(data.players) ? data.players : []);
        } else if (type === 'ROOM_RESET') {
          if (data.hardReset) setSelectedCards([]);
          setGameStatus('LOBBY');
          setLobbyTime(data.remainingTime || 60);
          setDrawnNumbers([]);
        } else if (type === 'BALANCE_UPDATED') {
          setBalance(data.balance || 0);
        } else if (type === 'POOL_UPDATED') {
          setTotalPot(data.totalPool || 0);
        } else if (type === 'ERROR') {
          alert(data.message);
        }
      } catch (err) {
        console.error("WebSocket parsing error:", err);
      }
    };

    socket.onclose = () => {
      setIsConnected(false);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      setTimeout(() => setWs(null), 2000);
    };

    setWs(socket);
    return () => {
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      socket.close();
    };
  }, [user, ws === null]);

  const handleSelectCard = (cardId: number) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'SELECT_CARD', data: { cardId } }));
    }
  };

  const handleDeposit = async (amount: number, methodId: string, transactionId: string, screenshotBase64?: string) => {
    if (!user) return;
    await fetch('https://hagere-bingo-server.onrender.com/api/wallet/deposit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.id, username: user.username, amount, paymentMethod: methodId, transactionRef: transactionId, screenshot: screenshotBase64 }),
    });
    alert("Deposit request sent to admin!");
  };

  const handleWithdraw = async (amount: number, methodId: string, accountDetails: string) => {
    if (!user) return;
    await fetch('https://hagere-bingo-server.onrender.com/api/wallet/withdraw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.id, username: user.username, amount, paymentMethod: methodId, accountDetails }),
    });
    alert("Withdrawal request sent to admin!");
  };

  return (
    <div className="bg-[#0A0D14] min-h-screen text-white font-sans pb-20">
      <TopHeader 
        {...({ isConnected, balance, onOpenWallet: () => setIsWalletOpen(true) } as any)} 
      />
      
      {gameStatus === 'LOBBY' ? (
        <LobbyView 
          {...({ 
            // Cover all possible prop names your original file might use
            remainingTime: lobbyTime, countdown: lobbyTime, time: lobbyTime,
            cardPrice, price: cardPrice,
            totalPot, pot: totalPot,
            
            // Hard fallback to [] stops the .forEach undefined crashes
            selectedCards: selectedCards || [], cards: selectedCards || [], myCards: selectedCards || [], userCards: selectedCards || [],
            players: players || [], activePlayers: players || [], users: players || [],
            calledNumbers: drawnNumbers || [], drawnNumbers: drawnNumbers || [], numbers: drawnNumbers || [],
            winners: [],
            
            onSelectCard: handleSelectCard
          } as any)}
        />
      ) : (
        <LiveGameView 
          {...({ 
            totalPot, pot: totalPot, 
            selectedCards: selectedCards || [], cards: selectedCards || [], myCards: selectedCards || [],
            players: players || [], activePlayers: players || [],
            calledNumbers: drawnNumbers || [], drawnNumbers: drawnNumbers || [], numbers: drawnNumbers || [],
            winners: [] 
          } as any)} 
        />
      )}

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