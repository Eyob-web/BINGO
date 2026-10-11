// server/src/enginnr/BingoRoom.ts
import { WebSocket } from 'ws';
import { query } from '../db';

export interface CardLock {
  cardId: number;
  userId: number;
  username: string;
}

export interface PlayerClient {
  userId: number;
  username: string;
  ws: WebSocket;
}

export class BingoRoom {
  public id: string = 'MAIN_BINGO_ROOM';
  public status: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'GAME_OVER' = 'LOBBY';
  public timeRemaining: number = 45;
  public totalPool: number = 0;
  public stakeAmount: number = 10;

  public lockedCards: Map<number, CardLock> = new Map();
  public drawnBalls: number[] = [];
  public currentBall: number | null = null;
  public connectedClients: Map<number, PlayerClient> = new Map();

  private loopTimer: NodeJS.Timeout | null = null;
  private gameLoopTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.startLobbyLoop();
  }

  /**
   * Register or reconnect a player WebSocket
   */
  public addPlayer(userId: number, username: string, ws: WebSocket) {
    this.connectedClients.set(userId, { userId, username, ws });

    // Send immediate snapshot to this connected player
    const snapshot = this.getSnapshotForUser(userId);
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ROOM_SNAPSHOT', data: snapshot }));
    }
  }

  /**
   * Handle player disconnection
   */
  public removePlayer(userId: number) {
    this.connectedClients.delete(userId);
  }

  /**
   * Authoritative card selection with zero-balance prevention
   */
  public async handleSelectCard(userId: number, username: string, cardId: number, ws: WebSocket) {
    if (this.status === 'PLAYING' || this.status === 'GAME_OVER') {
      ws.send(JSON.stringify({ type: 'ERROR', data: { message: 'Game is currently playing' } }));
      return;
    }

    if (cardId < 1 || cardId > 600) {
      ws.send(JSON.stringify({ type: 'ERROR', data: { message: 'Card number must be between 1 and 600' } }));
      return;
    }

    const existingLock = this.lockedCards.get(cardId);

    // 1. DESELECTION: Player is releasing their own card
    if (existingLock && existingLock.userId === userId) {
      this.lockedCards.delete(cardId);
      this.calculateTotalPool();
      this.broadcastCardLockUpdate();
      return;
    }

    // 2. TAKEN: Card chosen by someone else
    if (existingLock && existingLock.userId !== userId) {
      ws.send(JSON.stringify({ type: 'ERROR', data: { message: `Card #${cardId} has already been taken` } }));
      return;
    }

    // 3. AUTHORITATIVE BALANCE CHECK VIA DATABASE
    try {
      const res = await query('SELECT balance FROM users WHERE id = $1', [userId]);
      const userBalance = res.rows[0]?.balance !== undefined ? parseFloat(res.rows[0].balance) : 0;

      // Count how many cards the user has already locked
      const currentSelectedCards = Array.from(this.lockedCards.values()).filter((c) => c.userId === userId).length;
      const requiredBalance = (currentSelectedCards + 1) * this.stakeAmount;

      if (userBalance <= 0 || userBalance < requiredBalance) {
        ws.send(
          JSON.stringify({
            type: 'ERROR',
            data: { message: 'Insufficient balance to pick this card. Please deposit into your wallet.' },
          })
        );
        return;
      }
    } catch (err) {
      console.error('Failed to verify database balance during card selection:', err);
      ws.send(
        JSON.stringify({
          type: 'ERROR',
          data: { message: 'Database verification failed. Try again in a moment.' },
        })
      );
      return;
    }

    // 4. LOCK THE CARD
    this.lockedCards.set(cardId, { cardId, userId, username });
    this.calculateTotalPool();
    this.broadcastCardLockUpdate();
  }

  private calculateTotalPool() {
    this.totalPool = this.lockedCards.size * this.stakeAmount;
  }

  private broadcastCardLockUpdate() {
    this.broadcast({
      type: 'CARD_LOCK_UPDATE',
      data: {
        lockedCards: Array.from(this.lockedCards.values()),
        totalPool: this.totalPool,
      },
    });
  }

  public getSnapshotForUser(userId: number) {
    const myCards = Array.from(this.lockedCards.values())
      .filter((c) => c.userId === userId)
      .map((c) => c.cardId);

    return {
      status: this.status,
      timeRemaining: this.timeRemaining,
      totalPool: this.totalPool,
      lockedCards: Array.from(this.lockedCards.values()),
      myCardIds: myCards,
      drawnBalls: this.drawnBalls,
      currentBall: this.currentBall,
    };
  }

  private startLobbyLoop() {
    if (this.loopTimer) clearInterval(this.loopTimer);
    this.loopTimer = setInterval(() => {
      if (this.status === 'LOBBY' || this.status === 'COUNTDOWN') {
        if (this.timeRemaining > 0) {
          this.timeRemaining--;
          this.status = this.timeRemaining <= 10 ? 'COUNTDOWN' : 'LOBBY';
        } else {
          // Timer finished
          if (this.lockedCards.size > 0) {
            this.startGame();
          } else {
            // No players picked cards, reset lobby timer
            this.timeRemaining = 45;
            this.status = 'LOBBY';
          }
        }

        this.broadcast({
          type: 'ROOM_TICK',
          data: {
            status: this.status,
            timeRemaining: this.timeRemaining,
            totalPool: this.totalPool,
            lockedCards: Array.from(this.lockedCards.values()),
          },
        });
      }
    }, 1000);
  }

  private async startGame() {
    this.status = 'PLAYING';
    this.drawnBalls = [];
    this.currentBall = null;

    // Deduct stakes authoritatively from DB for all locked cards
    for (const lock of this.lockedCards.values()) {
      try {
        await query(
          'UPDATE users SET balance = balance - $1 WHERE id = $2 AND balance >= $1',
          [this.stakeAmount, lock.userId]
        );
      } catch (err) {
        console.error(`Failed to deduct stake for user ${lock.userId}:`, err);
      }
    }

    this.broadcast({
      type: 'GAME_STARTED',
      data: { totalPool: this.totalPool },
    });

    this.runBallCallerLoop();
  }

  private runBallCallerLoop() {
    if (this.gameLoopTimer) clearInterval(this.gameLoopTimer);

    // Call a new random bingo ball every 4 seconds
    this.gameLoopTimer = setInterval(() => {
      if (this.status !== 'PLAYING') {
        if (this.gameLoopTimer) clearInterval(this.gameLoopTimer);
        return;
      }

      if (this.drawnBalls.length >= 75) {
        this.endGameNoWinner();
        return;
      }

      let nextBall: number;
      do {
        nextBall = Math.floor(Math.random() * 75) + 1;
      } while (this.drawnBalls.includes(nextBall));

      this.drawnBalls.push(nextBall);
      this.currentBall = nextBall;

      let letter = 'B';
      if (nextBall >= 16 && nextBall <= 30) letter = 'I';
      else if (nextBall >= 31 && nextBall <= 45) letter = 'N';
      else if (nextBall >= 46 && nextBall <= 60) letter = 'G';
      else if (nextBall >= 61 && nextBall <= 75) letter = 'O';

      this.broadcast({
        type: 'BALL_DRAWN',
        data: {
          ball: nextBall,
          letter,
          drawnBalls: this.drawnBalls,
        },
      });
    }, 4000);
  }

  private endGameNoWinner() {
    if (this.gameLoopTimer) clearInterval(this.gameLoopTimer);
    this.status = 'GAME_OVER';

    this.broadcast({
      type: 'GAME_OVER',
      data: {
        winner: {
          winnersCount: 0,
          totalPool: this.totalPool,
          winners: [],
        },
      },
    });

    setTimeout(() => {
      this.resetToLobby();
    }, 8000);
  }

  public resetToLobby() {
    this.status = 'LOBBY';
    this.timeRemaining = 45;
    this.lockedCards.clear();
    this.drawnBalls = [];
    this.currentBall = null;
    this.totalPool = 0;
  }

  private broadcast(payload: { type: string; data: any }) {
    const raw = JSON.stringify(payload);
    for (const client of this.connectedClients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(raw);
      }
    }
  }
}

export const bingoRoom = new BingoRoom();