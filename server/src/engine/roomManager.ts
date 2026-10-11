
import * as fs from 'fs';
import * as path from 'path';
import { WebSocket } from 'ws';
import { BingoCard } from '../../scripts/generate500Cards';
import { computeCardBitmask, evaluateWin } from './winChecker';
import { calculateSplitPot } from './economyEngine';

export type RoomStatus = 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'GAME_OVER';

export interface ActivePlayerCard {
  userId: number;
  cardId: number;
  card: BingoCard;
}

export interface PlayerClient {
  userId: number;
  username: string;
  ws: WebSocket;
}

export class BingoRoom {
  public roomId: string;
  public stakeAmount: number;
  public status: RoomStatus = 'LOBBY';

  // Timer counters
  public lobbyTimeRemaining: number = 40;
  public countdownRemaining: number = 5;

  // Active cards and players
  public selectedCards: Map<number, ActivePlayerCard> = new Map();
  public connectedClients: Map<number, PlayerClient> = new Map();

  // Drawn game balls
  public drawnNumbers: number[] = [];
  public drawnSet: Set<number> = new Set();
  private availableBallPool: number[] = [];

  // Winners
  public winners: { userId: number; cardId: number; pattern: string; payout: number }[] = [];

  private timerInterval: NodeJS.Timeout | null = null;
  private ballInterval: NodeJS.Timeout | null = null;

  // Cached cards dictionary (1..500)
  private static cardsMap: Map<number, BingoCard> = new Map();

  constructor(roomId: string = 'default-room', stakeAmount: number = 10) {
    this.roomId = roomId;
    this.stakeAmount = stakeAmount;

    // Load static cards into Map once
    if (BingoRoom.cardsMap.size === 0) {
      const seedFile = path.resolve(process.cwd(), 'src/data/cards_seed.json');
      if (fs.existsSync(seedFile)) {
        const raw = fs.readFileSync(seedFile, 'utf-8');
        const allCards = JSON.parse(raw) as BingoCard[];
        for (const c of allCards) {
          BingoRoom.cardsMap.set(c.cardId, c);
        }
      }
    }

    this.startLobbyTimer();
  }

  // --- Client Management ---
  public addClient(client: PlayerClient) {
    this.connectedClients.set(client.userId, client);
    this.sendStateToClient(client);
  }

  public removeClient(userId: number) {
    this.connectedClients.delete(userId);
  }

  // --- Card Selection (Locking) ---
  public selectCard(userId: number, cardId: number): { success: boolean; message: string } {
    if (this.status !== 'LOBBY') {
      return { success: false, message: 'Card selection is closed for this round' };
    }

    if (cardId < 1 || cardId > 500) {
      return { success: false, message: 'Invalid card ID (Must be 1-500)' };
    }

    if (this.selectedCards.has(cardId)) {
      return { success: false, message: 'Card already selected by another player' };
    }

    let userCardsCount = 0;
    for (const card of this.selectedCards.values()) {
      if (card.userId === userId) userCardsCount++;
    }
    if (userCardsCount >= 4) {
      return { success: false, message: 'Maximum 4 cards per player' };
    }

    const cardData = BingoRoom.cardsMap.get(cardId);
    if (!cardData) {
      return { success: false, message: 'Card not found' };
    }

    this.selectedCards.set(cardId, {
      userId,
      cardId,
      card: cardData,
    });

    this.broadcast({
      type: 'CARD_LOCKED',
      cardId,
      userId,
      totalCardsSold: this.selectedCards.size,
    });

    return { success: true, message: 'Card selected' };
  }

  public deselectCard(userId: number, cardId: number): { success: boolean; message: string } {
    if (this.status !== 'LOBBY') {
      return { success: false, message: 'Cannot deselect cards once countdown starts' };
    }

    const card = this.selectedCards.get(cardId);
    if (!card || card.userId !== userId) {
      return { success: false, message: 'Card is not held by you' };
    }

    this.selectedCards.delete(cardId);

    this.broadcast({
      type: 'CARD_UNLOCKED',
      cardId,
      totalCardsSold: this.selectedCards.size,
    });

    return { success: true, message: 'Card released' };
  }

  // --- Room Lifecycle Timers ---
  private startLobbyTimer() {
    this.status = 'LOBBY';
    this.lobbyTimeRemaining = 40;

    if (this.timerInterval) clearInterval(this.timerInterval);

    this.timerInterval = setInterval(() => {
      this.lobbyTimeRemaining--;

      this.broadcast({
        type: 'LOBBY_TICK',
        timeRemaining: this.lobbyTimeRemaining,
        totalCardsSold: this.selectedCards.size,
      });

      if (this.lobbyTimeRemaining <= 0) {
        if (this.timerInterval) clearInterval(this.timerInterval);

        if (this.selectedCards.size >= 1) {
          this.startCountdown();
        } else {
          this.startLobbyTimer();
        }
      }
    }, 1000);
  }

  private startCountdown() {
    this.status = 'COUNTDOWN';
    this.countdownRemaining = 5;

    this.broadcast({
      type: 'COUNTDOWN_STARTED',
      countdownRemaining: this.countdownRemaining,
      totalCardsSold: this.selectedCards.size,
    });

    if (this.timerInterval) clearInterval(this.timerInterval);

    this.timerInterval = setInterval(() => {
      this.countdownRemaining--;

      this.broadcast({
        type: 'COUNTDOWN_TICK',
        countdownRemaining: this.countdownRemaining,
      });

      if (this.countdownRemaining <= 0) {
        if (this.timerInterval) clearInterval(this.timerInterval);
        this.startGameplay();
      }
    }, 1000);
  }

  // --- Ball Draw & Auto-Claim Loop ---
  private startGameplay() {
    this.status = 'PLAYING';
    this.drawnNumbers = [];
    this.drawnSet.clear();
    this.winners = [];

    this.availableBallPool = [];
    for (let i = 1; i <= 75; i++) this.availableBallPool.push(i);
    for (let i = this.availableBallPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.availableBallPool[i], this.availableBallPool[j]] = [this.availableBallPool[j], this.availableBallPool[i]];
    }

    this.broadcast({
      type: 'GAME_STARTED',
      totalCardsSold: this.selectedCards.size,
    });

    this.ballInterval = setInterval(() => {
      if (this.availableBallPool.length === 0) {
        this.endGame();
        return;
      }

      const ball = this.availableBallPool.pop()!;
      this.drawnNumbers.push(ball);
      this.drawnSet.add(ball);

      const currentBallWinners: { userId: number; cardId: number; pattern: string }[] = [];

      for (const [cardId, activeCard] of this.selectedCards.entries()) {
        const mask = computeCardBitmask(activeCard.card.grid, this.drawnSet);
        const winPattern = evaluateWin(mask);
        if (winPattern) {
          currentBallWinners.push({
            userId: activeCard.userId,
            cardId,
            pattern: winPattern,
          });
        }
      }

      this.broadcast({
        type: 'BALL_DRAWN',
        ball,
        drawnNumbers: this.drawnNumbers,
      });

      if (currentBallWinners.length > 0) {
        if (this.ballInterval) clearInterval(this.ballInterval);
        this.handleGameWin(currentBallWinners);
      }
    }, 3500);
  }

  private handleGameWin(winnersFound: { userId: number; cardId: number; pattern: string }[]) {
    this.status = 'GAME_OVER';

    const pot = calculateSplitPot(this.selectedCards.size, this.stakeAmount, 10, winnersFound.length);

    this.winners = winnersFound.map((w) => ({
      userId: w.userId,
      cardId: w.cardId,
      pattern: w.pattern,
      payout: pot.payoutPerWinner,
    }));

    this.broadcast({
      type: 'GAME_OVER',
      winners: this.winners,
      drawnNumbers: this.drawnNumbers,
      potSummary: pot,
    });

    setTimeout(() => {
      this.resetRoom();
    }, 10000);
  }

  private endGame() {
    if (this.ballInterval) clearInterval(this.ballInterval);
    this.status = 'GAME_OVER';
    this.broadcast({ type: 'GAME_OVER', winners: [], drawnNumbers: this.drawnNumbers });
    setTimeout(() => this.resetRoom(), 10000);
  }

  private resetRoom() {
    this.selectedCards.clear();
    this.drawnNumbers = [];
    this.drawnSet.clear();
    this.winners = [];
    this.startLobbyTimer();
  }

  // --- Network Broadcasting ---
  public broadcast(payload: Record<string, any>) {
    const data = JSON.stringify(payload);
    for (const client of this.connectedClients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(data);
      }
    }
  }

  public sendStateToClient(client: PlayerClient) {
    if (client.ws.readyState !== WebSocket.OPEN) return;

    const lockedCardIds: number[] = Array.from(this.selectedCards.keys());
    const myCards: { cardId: number; grid: number[][] }[] = [];
    for (const [cardId, activeCard] of this.selectedCards.entries()) {
      if (activeCard.userId === client.userId) {
        myCards.push({ cardId, grid: activeCard.card.grid });
      }
    }

    client.ws.send(
      JSON.stringify({
        type: 'ROOM_STATE',
        status: this.status,
        lobbyTimeRemaining: this.lobbyTimeRemaining,
        countdownRemaining: this.countdownRemaining,
        stakeAmount: this.stakeAmount,
        totalCardsSold: this.selectedCards.size,
        lockedCardIds,
        myCards,
        drawnNumbers: this.drawnNumbers,
        lastBall: this.drawnNumbers[this.drawnNumbers.length - 1] || null,
      })
    );
  }
}