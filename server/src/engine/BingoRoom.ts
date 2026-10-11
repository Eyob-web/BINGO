// server/src/engine/BingoRoom.ts
import { WebSocket } from 'ws';

export interface CardLock {
  cardId: number;
  userId: number;
  username: string;
}

export interface PlayerClient {
  userId: number;
  username: string;
  ws: WebSocket;
  balance?: number;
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
   * Called when a player joins the room
   */
  public handlePlayerJoin(userId: number, username: string, ws: WebSocket, balance?: number) {
    this.connectedClients.set(userId, { userId, username, ws, balance: balance ?? 0 });

    const snapshot = this.getSnapshotForUser(userId);
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ROOM_SNAPSHOT', data: snapshot }));
    }
  }

  public removePlayer(userId: number) {
    this.connectedClients.delete(userId);
  }

  /**
   * Card selection with authoritative balance guard
   */
  public async handleSelectCard(userId: number, cardId: number) {
    const player = this.connectedClients.get(userId);
    const ws = player?.ws;

    if (this.status === 'PLAYING' || this.status === 'GAME_OVER') {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ERROR', data: { message: 'Game already in progress' } }));
      }
      return;
    }

    if (cardId < 1 || cardId > 600) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ERROR', data: { message: 'Invalid card number' } }));
      }
      return;
    }

    const existingLock = this.lockedCards.get(cardId);

    // 1. Deselection: Player unselects their own card
    if (existingLock && existingLock.userId === userId) {
      this.lockedCards.delete(cardId);
      this.calculateTotalPool();
      this.broadcastCardLockUpdate();
      return;
    }

    // 2. Taken: Card already claimed by someone else
    if (existingLock && existingLock.userId !== userId) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ERROR', data: { message: `Card #${cardId} is already taken` } }));
      }
      return;
    }

    // 3. Balance verification
    const currentLockedCount = Array.from(this.lockedCards.values()).filter((c) => c.userId === userId).length;
    const requiredBalance = (currentLockedCount + 1) * this.stakeAmount;
    const userBalance = player?.balance ?? 0;

    if (userBalance <= 0 || userBalance < requiredBalance) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'ERROR',
            data: { message: 'Insufficient balance to select cards. Please deposit.' },
          })
        );
      }
      return;
    }

    // 4. Lock card
    const username = player?.username || `User_${userId}`;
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

  /**
   * Accepts both 0 arguments and 1 argument to satisfy all server.ts call sites
   */
  public getSnapshotForUser(userId?: number) {
    const myCards = userId
      ? Array.from(this.lockedCards.values())
          .filter((c) => c.userId === userId)
          .map((c) => c.cardId)
      : [];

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

  /**
   * Alias method for server.ts calls
   */
  public getSnapshot(userId?: number) {
    return this.getSnapshotForUser(userId);
  }

  private startLobbyLoop() {
    if (this.loopTimer) clearInterval(this.loopTimer);
    this.loopTimer = setInterval(() => {
      if (this.status === 'LOBBY' || this.status === 'COUNTDOWN') {
        if (this.timeRemaining > 0) {
          this.timeRemaining--;
          this.status = this.timeRemaining <= 10 ? 'COUNTDOWN' : 'LOBBY';
        } else {
          if (this.lockedCards.size > 0) {
            this.startGame();
          } else {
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

  private startGame() {
    this.status = 'PLAYING';
    this.drawnBalls = [];
    this.currentBall = null;

    this.broadcast({
      type: 'GAME_STARTED',
      data: { totalPool: this.totalPool },
    });

    this.runBallCallerLoop();
  }

  private runBallCallerLoop() {
    if (this.gameLoopTimer) clearInterval(this.gameLoopTimer);

    this.gameLoopTimer = setInterval(() => {
      if (this.status !== 'PLAYING') {
        if (this.gameLoopTimer) clearInterval(this.gameLoopTimer);
        return;
      }

      if (this.drawnBalls.length >= 75) {
        this.endGame();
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

  private endGame() {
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

  /**
   * Accepts optional argument to prevent argument count mismatch in server.ts
   */
  public resetToLobby(reason?: any) {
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