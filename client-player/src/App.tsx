import React, { useEffect, useState, useRef } from 'react';
import { LobbyView } from './components/LobbyView';
import { LiveGameView } from './components/LivegameView';
import { TopHeader } from './components/TopHeader';
import { WalletDrawer } from './components/WalletDrawer';

const WebApp = (window as any).Telegram?.WebApp;

class ErrorBoundary extends React.Component<any, any> {
  constructor(props: any) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error: any) { return { hasError: true, error }; }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 bg-[#0A0D14] text-white min-h-screen font-mono text-xs overflow-auto">
          <h2 className="text-xl font-bold text-red-500 mb-4">UI Render Error Prevented</h2>
          <pre className="bg-black p-4 rounded border border-red-500/30 text-red-400">{this.state.error?.message}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

// Generates a standard 5x5 Bingo Grid
const generateBingoGrid = () => {
  const getCol = (min: number, max: number) => {
    const nums = new Set<number>();
    while (nums.size < 5) nums.add(Math.floor(Math.random() * (max - min + 1)) + min);
    return Array.from(nums);
  };
  const b = getCol(1, 15);
  const i = getCol(16, 30);
  const n = getCol(31, 45); n[2] = 0; // Free space in center
  const g = getCol(46, 60);
  const o = getCol(61, 75);
  
  const grid = [];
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
  const [totalPot, setTotalPot] = useState(0);
  
  const [selectedCards, setSelectedCards] = useState<number[]>([]);
  const [takenCards, setTakenCards] = useState<number[]>([]);
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  
  const [balance, setBalance] = useState(0);
  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const pingIntervalRef = useRef<number | null>(null);

  // Locks the generated grids in memory to prevent number swapping
  const cardGridsRef = useRef<Record<number, number[][]>>({});

  useEffect(() => {
    if (WebApp) {
      try {
        WebApp.ready();
        WebApp.expand();
        if (WebApp.initDataUnsafe?.user) {
          setUser(WebApp.initDataUnsafe.user);
          return;
        }
      } catch (e) {}
    }
    setUser({ id: 'DemoUser_' + Math.floor(Math.random() * 10000), username: 'DemoUser' });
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
          } else if (type === 'POOL_UPDATED') {
            setTotalPot(data.totalPool || 0);
            setTakenCards(Array.isArray(data.takenCards) ? data.takenCards : []);
          } else if (type === 'ROOM_RESET') {
            if (data.hardReset) { 
              setSelectedCards([]); 
              setTakenCards([]); 
              cardGridsRef.current = {}; // Clears grids for the new round
            }
            setGameStatus('LOBBY');
            setLobbyTime(data.remainingTime || 60);
            setDrawnNumbers([]);
          } else if (type === 'BALANCE_UPDATED') {
            setBalance(data.balance || 0);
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
    // Prevent frontend from allowing more than 4 cards
    if (!selectedCards.includes(cardId) && selectedCards.length >= 4) {
      alert("Maximum 4 cards allowed per player!");
      return;
    }
    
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
            currentUserId={user?.id || 0}
            timeRemaining={lobbyTime || 0}
            roomStatus={gameStatus as any}
            totalPool={totalPot || 0}
            stakeAmount={cardPrice || 10}
            selectedCardIds={selectedCards || []}
            lockedCards={(takenCards || []).map(id => ({ cardId: id, userId: 0, username: 'Taken' }))}
            walletBalance={balance || 0}
            onOpenWallet={() => setIsWalletOpen(true)}
            onToggleCard={handleSelectCard}
          />
        ) : (
          <LiveGameView 
            drawnNumbers={drawnNumbers || []}
            lastBall={drawnNumbers.length > 0 ? drawnNumbers[drawnNumbers.length - 1] : null}
            myCards={(selectedCards || []).map(id => {
              // Checks if grid exists, if not generates it ONCE
              if (!cardGridsRef.current[id]) {
                cardGridsRef.current[id] = generateBingoGrid();
              }
              return { cardId: id, grid: cardGridsRef.current[id] };
            })}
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