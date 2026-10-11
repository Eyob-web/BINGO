// client-player/src/App.tsx
import { useState, useEffect, useCallback } from 'react';
import { wsManager } from './services/socket';
import { LobbyView, type LockedCardInfo } from './components/LobbyView';
import { GameView } from './components/GameView';
import { WalletDrawer } from './components/WalletDrawer';
import { useTelegramAuth } from './hooks/useTelegramAuth';
import {
  announceBall,
  resetAudioCaller,
  playWinCelebration,
  unlockMobileAudio,
  stopAllAudio,
} from './utils/bingoAudio';
import { Trophy, Users, Wallet, User as UserIcon } from 'lucide-react';

const API_BASE =
  typeof window !== 'undefined' && window.location.hostname === 'localhost'
    ? 'http://localhost:4000'
    : (import.meta.env.VITE_API_URL || 'https://hagere-bingo-server.onrender.com');

const STAKE_PER_CARD = 10;

export default function App() {
  const { user, token, loading } = useTelegramAuth();
  const [roomStatus, setRoomStatus] = useState<'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'GAME_OVER'>('LOBBY');
  const [timeRemaining, setTimeRemaining] = useState<number>(45);
  const [totalPool, setTotalPool] = useState<number>(0);
  const [lockedCards, setLockedCards] = useState<LockedCardInfo[]>([]);
  const [mySelectedCardIds, setMySelectedCardIds] = useState<number[]>([]);

  const [currentBall, setCurrentBall] = useState<number | null>(null);
  const [drawnBalls, setDrawnBalls] = useState<number[]>([]);
  const [winDetails, setWinDetails] = useState<any | null>(null);

  const [isWalletOpen, setIsWalletOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number>(0.0);

  const fetchRealBalance = useCallback(async (uid: number) => {
    try {
      const res = await fetch(`${API_BASE}/api/wallet/balance?userId=${uid}`);
      if (res.ok) {
        const data = await res.json();
        if (data.balance !== undefined) {
          setWalletBalance(Number(data.balance));
        }
      }
    } catch (err) {
      console.error('Failed to fetch real balance:', err);
    }
  }, []);

  useEffect(() => {
    document.title = "Gojjo Bingo";
    if (user?.id) {
      fetchRealBalance(user.id);
    }
  }, [user, fetchRealBalance]);

  useEffect(() => {
    if (!token) return;

    wsManager.connect(token);

    const handleSnapshot = (data: any) => {
      setRoomStatus(data.status);
      setTimeRemaining(data.timeRemaining);
      if (data.totalPool !== undefined) setTotalPool(data.totalPool);
      if (data.lockedCards) setLockedCards(data.lockedCards);
      if (data.myCardIds) setMySelectedCardIds(data.myCardIds);
      if (data.drawnBalls) setDrawnBalls(data.drawnBalls);
      if (data.currentBall !== undefined) setCurrentBall(data.currentBall);
      if (data.userBalance !== undefined) setWalletBalance(Number(data.userBalance));
    };

    const handleTick = (data: any) => {
      setRoomStatus(data.status);
      setTimeRemaining(data.timeRemaining);
      if (data.totalPool !== undefined) setTotalPool(data.totalPool);
      if (data.lockedCards) {
        setLockedCards(data.lockedCards);
        if (user) {
          const myCards = data.lockedCards
            .filter((c: LockedCardInfo) => c.userId === user.id)
            .map((c: LockedCardInfo) => c.cardId);
          setMySelectedCardIds(myCards);
        }
      }
    };

    const handleLockUpdate = (data: any) => {
      if (data.lockedCards) setLockedCards(data.lockedCards);
      if (data.totalPool !== undefined) setTotalPool(data.totalPool);
    };

    const handleGameStarted = (data: any) => {
      resetAudioCaller();
      setRoomStatus('PLAYING');
      setDrawnBalls([]);
      setCurrentBall(null);
      setWinDetails(null);
      if (data.totalPool !== undefined) setTotalPool(data.totalPool);
      if (user?.id) fetchRealBalance(user.id);
    };

    const handleBallDrawn = (data: any) => {
      setCurrentBall(data.ball);
      setDrawnBalls(data.drawnBalls || []);
      announceBall(data.letter, data.ball);
    };

    const handleGameOver = (data: any) => {
      setRoomStatus('GAME_OVER');
      setWinDetails(data.winner);
      playWinCelebration();
      if (user?.id) fetchRealBalance(user.id);
    };

    const handleError = (data: any) => {
      if (data?.message && data.message.toLowerCase().includes('balance')) {
        setIsWalletOpen(true);
      }
    };

    wsManager.on('ROOM_SNAPSHOT', handleSnapshot);
    wsManager.on('ROOM_TICK', handleTick);
    wsManager.on('CARD_LOCK_UPDATE', handleLockUpdate);
    wsManager.on('GAME_STARTED', handleGameStarted);
    wsManager.on('BALL_DRAWN', handleBallDrawn);
    wsManager.on('GAME_OVER', handleGameOver);
    wsManager.on('ERROR', handleError);

    const handleUnload = () => {
      stopAllAudio();
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      stopAllAudio();
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);

      wsManager.off('ROOM_SNAPSHOT', handleSnapshot);
      wsManager.off('ROOM_TICK', handleTick);
      wsManager.off('CARD_LOCK_UPDATE', handleLockUpdate);
      wsManager.off('GAME_STARTED', handleGameStarted);
      wsManager.off('BALL_DRAWN', handleBallDrawn);
      wsManager.off('GAME_OVER', handleGameOver);
      wsManager.off('ERROR', handleError);
    };
  }, [token, user, fetchRealBalance]);

  const handleToggleCard = (cardId: number) => {
    const isAlreadySelected = mySelectedCardIds.includes(cardId);

    // If attempting to select an additional card
    if (!isAlreadySelected) {
      const projectedCost = (mySelectedCardIds.length + 1) * STAKE_PER_CARD;

      // Prevent selection if balance is zero or insufficient
      if (walletBalance <= 0 || walletBalance < projectedCost) {
        setIsWalletOpen(true);
        return;
      }
    }

    unlockMobileAudio();
    wsManager.send('SELECT_CARD', { cardId });
  };

  const handleDeposit = async (amount: number, methodId: string, transactionId: string) => {
    if (!user?.id) return;
    const res = await fetch(`${API_BASE}/api/wallet/deposit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        amount,
        paymentMethodId: methodId,
        transactionRef: transactionId,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Deposit submission failed');
    }
    fetchRealBalance(user.id);
  };

  const handleWithdraw = async (amount: number, methodId: string, accountDetails: string) => {
    if (!user?.id) return;
    const res = await fetch(`${API_BASE}/api/wallet/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        amount,
        paymentMethodId: methodId,
        accountDetails,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Withdrawal submission failed');
    }
    fetchRealBalance(user.id);
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-[#0B0F15] text-white flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#F59E0B] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 w-full h-[100dvh] bg-[#0B0F15] text-white flex flex-col overflow-hidden select-none touch-manipulation">
      {/* HEADER */}
      <header className="h-12 bg-[#121824] border-b border-[#1E293B] px-3 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded-lg bg-[#F59E0B] text-black font-black flex items-center justify-center text-xs shadow-md">
            GB
          </div>
          <span className="font-black text-sm tracking-wide text-white">GOJJO BINGO</span>
        </div>

        {/* WALLET BUTTON */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setIsWalletOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-[#1E293B] hover:bg-[#2A374E] active:scale-95 transition border border-[#334155]"
          >
            <Wallet className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span className="text-xs font-black text-emerald-400 font-mono">
              {walletBalance.toFixed(2)} ETB
            </span>
          </button>

          <div className="w-7 h-7 rounded-full bg-[#1E293B] border border-[#334155] flex items-center justify-center text-gray-300">
            <UserIcon className="w-3.5 h-3.5" />
          </div>
        </div>
      </header>

      {/* GAME OVER MODAL */}
      {roomStatus === 'GAME_OVER' && winDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="bg-[#121824] border border-[#F59E0B] rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-[#2B2111] border border-[#F59E0B] text-[#F59E0B] flex items-center justify-center mx-auto shadow-lg shadow-[#F59E0B]/30">
              <Trophy className="w-8 h-8 animate-bounce" />
            </div>

            <div>
              <h2 className="text-xl font-black text-white">BINGO! GAME OVER</h2>
              <p className="text-xs text-gray-400 mt-1">
                {winDetails.winnersCount > 1
                  ? `Prize shared between ${winDetails.winnersCount} winners!`
                  : 'We have a solo winner!'}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0E131C] border border-[#222E44] space-y-1">
              <span className="text-[10px] uppercase font-bold text-gray-400">Total Pot Disbursed</span>
              <div className="text-2xl font-black text-[#10B981]">
                {Number(winDetails.totalPool).toFixed(2)} ETB
              </div>
              {winDetails.winnersCount > 1 && (
                <span className="text-[11px] font-bold text-[#F59E0B] block">
                  Each winner: {Number(winDetails.prizePerWinner).toFixed(2)} ETB
                </span>
              )}
            </div>

            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {winDetails.winners?.map((w: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#182132] text-xs">
                  <div className="flex items-center space-x-2">
                    <Users className="w-3.5 h-3.5 text-gray-400" />
                    <span className="font-bold text-white">@{w.username}</span>
                    <span className="text-[10px] text-gray-400 font-mono">(Card #{w.cardId})</span>
                  </div>
                  <span className="font-black text-[#10B981]">+{w.prizeAmount} ETB</span>
                </div>
              ))}
            </div>

            <p className="text-[10px] text-gray-400 font-semibold">
              Returning to lobby in a few seconds...
            </p>
          </div>
        </div>
      )}

      {/* VIEWS */}
      {roomStatus === 'LOBBY' || roomStatus === 'COUNTDOWN' ? (
        <div className="flex-1 overflow-y-auto p-3">
          <LobbyView
            currentUserId={user?.id || 0}
            timeRemaining={timeRemaining}
            roomStatus={roomStatus}
            totalPool={totalPool}
            stakeAmount={STAKE_PER_CARD}
            selectedCardIds={mySelectedCardIds}
            lockedCards={lockedCards}
            walletBalance={walletBalance}
            onOpenWallet={() => setIsWalletOpen(true)}
            onToggleCard={handleToggleCard}
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 w-full overflow-hidden">
          <GameView
            currentBall={currentBall}
            drawnBalls={drawnBalls}
            mySelectedCardIds={mySelectedCardIds}
            totalPool={totalPool}
          />
        </div>
      )}

      {/* WALLET DRAWER */}
      <WalletDrawer
        isOpen={isWalletOpen}
        onClose={() => setIsWalletOpen(false)}
        balance={walletBalance}
        onDeposit={handleDeposit}
        onWithdraw={handleWithdraw}
      />
    </div>
  );
}