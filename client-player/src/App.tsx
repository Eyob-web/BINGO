import React, { useEffect, useState, useRef } from 'react';
import WebApp from '@twa-dev/sdk';
import { LobbyView } from './components/LobbyView';
import { LiveGameView } from './components/LivegameView';
import { TopHeader } from './components/TopHeader';
import { WalletDrawer } from './components/WalletDrawer';

// Catches UI crashes to prevent the "Black Screen of Death"
class ErrorBoundary extends React.Component<any, any> {
  constructor(props: any) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error: any) { return { hasError: true, error }; }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 bg-[#0A0D14] text-white min-h-screen font-mono text-xs overflow-auto">
          <h2 className="text-xl font-bold text-red-500 mb-4">UI Render Error Prevented</h2>
          <p className="mb-4 text-gray-400">The app prevented a black screen crash caused by missing data.</p>
          <pre className="bg-black p-4 rounded border border-red-500/30 text-red-400">{this.state.error?.message}</pre>
          <pre className="mt-4 bg-gray-900 p-4 rounded text-gray-500 overflow-x-auto">{this.state.error?.stack}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const [gameStatus, setGameStatus] = useState<'LOBBY' | 'PLAYING' | 'ENDED'>('LOBBY');
  const [lobbyTime, setLobbyTime] = useState(60);
  const [cardPrice, setCardPrice] = useState(10);
  const [totalPot, setTotalPot] = useState(0);
  
  const [selectedCards, setSelectedCards] = useState<number[]>([]);
  const [takenCards, setTakenCards] = useState<number[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  
  const [balance, setBalance] = useState(0);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const pingIntervalRef = useRef<number | null>(null);

  // Provides exactly 600 cards so LobbyView's .forEach or .map never crashes!
  const masterCardList = Array.from({ length: 600 }, (_, i) => i + 1);

  useEffect(() => {
    WebApp.ready();
    WebApp.expand();
    const twaUser = WebApp.initDataUnsafe?.user;
    if (twaUser) setUser(twaUser);
    else setUser({ id: 'DemoUser_' + Math.floor(Math.random() * 10000), username: 'DemoUser' });
  }, []);

  useEffect(() => {
    if (!user) return;
    let socket: WebSocket;
    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;
      socket = new WebSocket('wss://hagere-bingo-server.onrender.com');

      socket.onopen = () => {
        setIsConnected(true);
        socket.send(JSON.stringify({ type: 'AUTH', data: { userId: user.id, username: user.username, first_name: user.first_name } }));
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
            setTakenCards(Array.isArray(data.takenCards) ? data.takenCards : []);
            setDrawnNumbers(Array.isArray(data.drawnNumbers) ? data.drawnNumbers : []);
            setBalance(data.balance || 0);
          } else if (type === 'ROOM_CONFIG_UPDATED') {
            setCardPrice(data.cardPrice || 10);
            setLobbyTime(data.remainingTime || 0);
          } else if (type === 'CARD_SELECTION_UPDATED') {
            setSelectedCards(Array.isArray(data.selectedCards) ? data.selectedCards : []);
            setBalance(data.balance || 0);
            setTotalPot(data.totalPool || 0);
            setTakenCards(Array.isArray(data.takenCards) ? data.takenCards : []);
          } else if (type === 'TIMER_TICK') {
            setLobbyTime(data.remainingTime || 0);
            setGameStatus(data.status || 'LOBBY');
          } else if (type === 'GAME_STARTED') {
            setGameStatus('PLAYING');
            setTotalPot(data.totalPool || 0);
            setDrawnNumbers(Array.isArray(data.drawnNumbers) ? data.drawnNumbers : []);
          } else if (type === 'NUMBER_DRAWN') {
            setDrawnNumbers(Array.isArray(data.drawnNumbers) ? data.drawnNumbers : []);
          } else if (type === 'PLAYERS_UPDATED') {
            setPlayers(Array.isArray(data.players) ? data.players : []);
          } else if (type === 'POOL_UPDATED') {
            setTotalPot(data.totalPool || 0);
            setTakenCards(Array.isArray(data.takenCards) ? data.takenCards : []);
          } else if (type === 'ROOM_RESET') {
            if (data.hardReset) { setSelectedCards([]); setTakenCards([]); }
            setGameStatus('LOBBY');
            setLobbyTime(data.remainingTime || 60);
            setDrawnNumbers([]);
          } else if (type === 'BALANCE_UPDATED') {
            setBalance(data.balance || 0);
          } else if (type === 'ERROR') {
            alert(data.message);
          }
        } catch (err) { console.error(err); }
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
    <ErrorBoundary>
      <div className="bg-[#0A0D14] min-h-screen text-white font-sans pb-20">
        <TopHeader 
          {...({ isConnected, balance, user: user || {}, onOpenWallet: () => setIsWalletOpen(true) } as any)} 
        />
        
        {gameStatus === 'LOBBY' ? (
          <LobbyView 
            {...({ 
              remainingTime: lobbyTime || 0, countdown: lobbyTime || 0, time: lobbyTime || 0,
              cardPrice: cardPrice || 10, price: cardPrice || 10,
              totalPot: totalPot || 0, pot: totalPot || 0, balance: balance || 0,
              
              cards: masterCardList, allCards: masterCardList, bingoCards: masterCardList,
              
              selectedCards: selectedCards || [], myCards: selectedCards || [], userCards: selectedCards || [],
              takenCards: takenCards || [], bookedCards: takenCards || [], disabledCards: takenCards || [], soldCards: takenCards || [], occupiedCards: takenCards || [],
              players: players || [], activePlayers: players || [], users: players || [], connectedClients: players || [],
              calledNumbers: drawnNumbers || [], drawnNumbers: drawnNumbers || [], numbers: drawnNumbers || [],
              winners: [], history: [], transactions: [], user: user || {},
              
              onSelectCard: handleSelectCard
            } as any)}
          />
        ) : (
          <LiveGameView 
            {...({ 
              totalPot: totalPot || 0, pot: totalPot || 0, 
              cards: masterCardList,
              selectedCards: selectedCards || [], myCards: selectedCards || [],
              takenCards: takenCards || [], bookedCards: takenCards || [],
              players: players || [], activePlayers: players || [], users: players || [], connectedClients: players || [],
              calledNumbers: drawnNumbers || [], drawnNumbers: drawnNumbers || [], numbers: drawnNumbers || [],
              winners: [], user: user || {} 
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
    </ErrorBoundary>
  );
}