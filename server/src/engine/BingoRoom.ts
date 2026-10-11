// server/src/engine/BingoRoom.ts
import { WebSocket } from 'ws';
import { runtimeGameConfig } from '../routes/admin';

export interface PlayerClient {
  userId: number;
  username: string;
  ws: WebSocket;
  selectedCardIds: number[];
}

export interface LockedCardInfo {
  cardId: number;
  userId: number;
  username: string;
}

export interface RoundWinner {
  userId: number;
  username: string;
  cardId: number;
  prizeAmount: number;
}

export interface GameOverPayload {
  totalPool: number;
  winnersCount: number;
  prizePerWinner: number;
  winners: RoundWinner[];
}

// Seeded PRNG (Mulberry32) guaranteeing unique, collision-free cards per ID
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getCardMatrix(cardId: number): number[][] {
  const rng = mulberry32(cardId * 100003 + 7919);
  const columns: number[][] = [];

  for (let c = 0; c < 5; c++) {
    const min = c * 15 + 1;
    const pool = Array.from({ length: 15 }, (_, i) => min + i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    columns.push(pool.slice(0, 5));
  }

  const matrix: number[][] = [];
  for (let r = 0; r < 5; r++) {
    const row: number[] = [];
    for (let c = 0; c < 5; c++) {
      if (r === 2 && c === 2) {
        row.push(0); // FREE Center
      } else {
        row.push(columns[c][r]);
      }
    }
    matrix.push(row);
  }
  return matrix;
}

export function checkCardWin(matrix: number[][], drawnSet: Set<number>): boolean {
  const isMarked = (r: number, c: number): boolean => {
    const val = matrix[r][c];
    return val === 0 || drawnSet.has(val);
  };

  // Rows
  for (let r = 0; r < 5; r++) {
    if ([0, 1, 2, 3, 4].every((c) => isMarked(r, c))) return true;
  }

  // Columns
  for (let c = 0; c < 5; c++) {
    if ([0, 1, 2, 3, 4].every((r) => isMarked(r, c))) return true;
  }

  // Diagonal 1 (\)
  if ([0, 1, 2, 3, 4].every((i) => isMarked(i, i))) return true;

  // Diagonal 2 (/)
  if ([0, 1, 2, 3, 4].every((i) => isMarked(i, 4 - i))) return true;

  return false;
}

export class BingoRoom {
  public id: string;
  public status: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'GAME_OVER' = 'LOBBY';
  public lobbyRemaining: number;
  public countdownRemaining: number;
  public players: Map<number, PlayerClient> = new Map();
  public drawnBalls: number[] = [];
  public currentBall: number | null = null;

  private timer: NodeJS.Timeout | null = null;
  private drawTimer: NodeJS.Timeout | null = null;
  private availableBalls: number[] = [];

  constructor(id: string) {
    this.id = id;
    this.lobbyRemaining = runtimeGameConfig.lobbyDurationSeconds || 45;
    this.countdownRemaining = runtimeGameConfig.countdownDurationSeconds || 5;
    this.startLobbyTimer();
  }

  public broadcast(payload: object) {
    const message = JSON.stringify(payload);
    for (const player of this.players.values()) {
      if (player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(message);
      }
    }
  }

  public handlePlayerJoin(userId: number, username: string, ws: WebSocket) {
    const existing = this.players.get(userId);
    const existingCards = existing ? existing.selectedCardIds : [];

    this.players.set(userId, {
      userId,
      username,
      ws,
      selectedCardIds: existingCards,
    });

    // Provide full instant state to reconnecting or refreshing socket
    ws.send(
      JSON.stringify({
        type: 'ROOM_SNAPSHOT',
        status: this.status,
        timeRemaining: this.status === 'COUNTDOWN' ? this.countdownRemaining : this.lobbyRemaining,
        totalPool: this.calculateTotalPool(),
        lockedCards: this.getLockedCards(),
        myCardIds: existingCards,
        drawnBalls: this.drawnBalls,
        currentBall: this.currentBall,
      })
    );
  }

  public getLockedCards(): LockedCardInfo[] {
    const list: LockedCardInfo[] = [];
    for (const player of this.players.values()) {
      for (const cardId of player.selectedCardIds) {
        list.push({
          cardId,
          userId: player.userId,
          username: player.username,
        });
      }
    }
    return list;
  }

  public calculateTotalPool(): number {
    const totalCards = this.getLockedCards().length;
    const stake = runtimeGameConfig.defaultStakeAmount || 10;
    const rakePercent = runtimeGameConfig.platformRakePercentage || 15;
    const gross = totalCards * stake;
    const rake = (gross * rakePercent) / 100;
    return Math.max(0, gross - rake);
  }

  public startLobbyTimer() {
    if (this.timer) clearInterval(this.timer);

    this.timer = setInterval(() => {
      if (this.status === 'LOBBY') {
        this.lobbyRemaining -= 1;

        this.broadcast({
          type: 'ROOM_TICK',
          status: 'LOBBY',
          timeRemaining: Math.max(0, this.lobbyRemaining),
          totalPool: this.calculateTotalPool(),
          lockedCards: this.getLockedCards(),
        });

        if (this.lobbyRemaining <= 0) {
          const activeCardsCount = this.getLockedCards().length;
          const minRequired = runtimeGameConfig.minPlayersToStart || 1;

          if (activeCardsCount < minRequired) {
            this.lobbyRemaining = runtimeGameConfig.lobbyDurationSeconds || 45;
            this.broadcast({
              type: 'NOTICE',
              message: 'Waiting for players to lock cards...',
            });
            return;
          }

          this.status = 'COUNTDOWN';
          this.countdownRemaining = runtimeGameConfig.countdownDurationSeconds || 5;
        }
      } else if (this.status === 'COUNTDOWN') {
        this.countdownRemaining -= 1;

        this.broadcast({
          type: 'ROOM_TICK',
          status: 'COUNTDOWN',
          timeRemaining: Math.max(0, this.countdownRemaining),
          totalPool: this.calculateTotalPool(),
          lockedCards: this.getLockedCards(),
        });

        if (this.countdownRemaining <= 0) {
          this.startGameDraw();
        }
      }
    }, 1000);
  }

  public handleSelectCard(userId: number, cardId: number): boolean {
    const player = this.players.get(userId);
    if (!player || this.status !== 'LOBBY') return false;

    // Check if another player holds this card
    for (const [otherId, otherPlayer] of this.players.entries()) {
      if (otherId !== userId && otherPlayer.selectedCardIds.includes(cardId)) {
        player.ws.send(
          JSON.stringify({
            type: 'NOTICE',
            message: 'This card was just taken by another player!',
          })
        );
        return false;
      }
    }

    const maxCards = runtimeGameConfig.maxCardsPerPlayer || 4;

    if (player.selectedCardIds.includes(cardId)) {
      player.selectedCardIds = player.selectedCardIds.filter((id) => id !== cardId);
    } else {
      if (player.selectedCardIds.length >= maxCards) {
        player.ws.send(
          JSON.stringify({
            type: 'NOTICE',
            message: `Maximum ${maxCards} cards allowed per round`,
          })
        );
        return false;
      }
      player.selectedCardIds.push(cardId);
    }

    this.broadcast({
      type: 'CARD_LOCK_UPDATE',
      lockedCards: this.getLockedCards(),
      totalPool: this.calculateTotalPool(),
    });

    return true;
  }

  public startGameDraw() {
    if (this.timer) clearInterval(this.timer);
    this.status = 'PLAYING';
    this.drawnBalls = [];
    this.availableBalls = Array.from({ length: 75 }, (_, i) => i + 1);

    for (let i = this.availableBalls.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.availableBalls[i], this.availableBalls[j]] = [this.availableBalls[j], this.availableBalls[i]];
    }

    this.broadcast({
      type: 'GAME_STARTED',
      status: 'PLAYING',
      lockedCards: this.getLockedCards(),
      totalPool: this.calculateTotalPool(),
    });

    const intervalMs = (runtimeGameConfig.ballDrawIntervalSeconds || 3.5) * 1000;

    this.drawTimer = setInterval(() => {
      if (this.availableBalls.length === 0) {
        this.endGame(null);
        return;
      }

      const nextBall = this.availableBalls.pop()!;
      this.currentBall = nextBall;
      this.drawnBalls.push(nextBall);

      let letter = 'B';
      if (nextBall > 15 && nextBall <= 30) letter = 'I';
      else if (nextBall > 30 && nextBall <= 45) letter = 'N';
      else if (nextBall > 45 && nextBall <= 60) letter = 'G';
      else if (nextBall > 60) letter = 'O';

      this.broadcast({
        type: 'BALL_DRAWN',
        ball: nextBall,
        letter,
        drawnBalls: this.drawnBalls,
      });

      // Win verification across all cards
      const drawnSet = new Set(this.drawnBalls);
      const roundWinners: { userId: number; username: string; cardId: number }[] = [];

      for (const player of this.players.values()) {
        for (const cardId of player.selectedCardIds) {
          const matrix = getCardMatrix(cardId);
          if (checkCardWin(matrix, drawnSet)) {
            roundWinners.push({
              userId: player.userId,
              username: player.username,
              cardId,
            });
          }
        }
      }

      if (roundWinners.length > 0) {
        const totalPool = this.calculateTotalPool();
        const splitPrize = totalPool / roundWinners.length;

        const payoutData: GameOverPayload = {
          totalPool,
          winnersCount: roundWinners.length,
          prizePerWinner: parseFloat(splitPrize.toFixed(2)),
          winners: roundWinners.map((w) => ({
            ...w,
            prizeAmount: parseFloat(splitPrize.toFixed(2)),
          })),
        };

        this.endGame(payoutData);
      }
    }, intervalMs);
  }

  public endGame(winnerInfo: GameOverPayload | null) {
    if (this.drawTimer) {
      clearInterval(this.drawTimer);
      this.drawTimer = null;
    }
    this.status = 'GAME_OVER';

    this.broadcast({
      type: 'GAME_OVER',
      winner: winnerInfo,
      drawnBalls: this.drawnBalls,
    });

    setTimeout(() => {
      this.status = 'LOBBY';
      this.lobbyRemaining = runtimeGameConfig.lobbyDurationSeconds || 45;
      this.countdownRemaining = runtimeGameConfig.countdownDurationSeconds || 5;
      this.drawnBalls = [];
      this.currentBall = null;

      for (const player of this.players.values()) {
        player.selectedCardIds = [];
      }

      this.startLobbyTimer();
    }, 8000);
  }
}