import { WebSocket } from 'ws';
import { db } from '../store';

export interface ConnectedPlayer {
  userId: string;
  username: string;
  ws: WebSocket;
  selectedCards: number[];
}

export class BingoRoom {
  public id: string;
  public status: 'LOBBY' | 'PLAYING' | 'ENDED' = 'LOBBY';
  public connectedClients: Map<string, ConnectedPlayer> = new Map();
  public totalPool: number = 0;
  public cardPrice: number = 10;
  public lobbyDuration: number = 60;
  public minCardsToStart: number = 2;
  public remainingTime: number = 60;
  public drawnNumbers: number[] = [];
  
  public cardFunding: Map<number, 'MAIN' | 'BONUS'> = new Map();
  public cardOwners: Map<number, string> = new Map();

  private drawPile: number[] = [];
  private timer: NodeJS.Timeout | null = null;
  private gameInterval: NodeJS.Timeout | null = null;

  constructor(id: string) {
    this.id = id;
    
    // 🚨 FIX: Wipe out any ghost cards from the DB on startup so it never starts empty
    db.clearAllActiveCards();
    this.cardFunding.clear();
    this.cardOwners.clear();
    this.totalPool = 0;

    const settings = db.getSettings();
    this.lobbyDuration = Number(settings.lobbyDuration) || 60;
    this.cardPrice = Number(settings.cardPrice) || 10;
    
    // 🚨 FIX: Hard lock to guarantee it NEVER drops below 2 players
    this.minCardsToStart = Math.max(2, Number(settings.minCardsToStart) || 2); 
    
    this.startLobbyTimer();
  }

  public getPrizePool(): number {
    const takePercentage = Number(db.getSettings().systemPercentage) || 0;
    return Number(this.totalPool) * (1 - (takePercentage / 100));
  }

  public getAllTakenCards(): number[] {
    return Array.from(this.cardOwners.keys());
  }

  public updateConfig(lobbyDuration: number, cardPrice: number, minCardsToStart: number, systemPercentage: number, ballCalloutSpeed: number) {
    this.lobbyDuration = Number(lobbyDuration);
    this.cardPrice = Number(cardPrice);
    this.minCardsToStart = Math.max(2, Number(minCardsToStart));
    if (this.status === 'LOBBY') this.remainingTime = this.lobbyDuration;
    db.saveSettings(lobbyDuration, cardPrice, minCardsToStart, systemPercentage, ballCalloutSpeed);
    this.broadcast({ type: 'ROOM_CONFIG_UPDATED', data: { cardPrice: this.cardPrice, lobbyDuration: this.lobbyDuration, minCardsToStart: this.minCardsToStart, remainingTime: this.remainingTime } });
  }

  public handlePlayerJoin(userId: string, username: string, ws: WebSocket) {
    const balance = db.getBalance(userId);
    const selectedCards = db.getActiveCards(userId);
    this.connectedClients.set(userId, { userId, username, ws, selectedCards });
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ROOM_STATE', data: { status: this.status, remainingTime: this.remainingTime, cardPrice: this.cardPrice, totalPool: this.getPrizePool(), prizePool: this.getPrizePool(), selectedCards, takenCards: this.getAllTakenCards(), drawnNumbers: this.drawnNumbers, balance } }));
    }
    this.broadcastPlayerList();
  }

  public removePlayer(userId: string) {
    this.connectedClients.delete(userId);
    this.broadcastPlayerList();
  }

  public handleSelectCard(userId: string, rawCardId: any, preferredWallet: 'MAIN' | 'BONUS' = 'MAIN'): { success: boolean; error?: string } {
    const player = this.connectedClients.get(userId);
    if (!player) return { success: false, error: 'Session not found. Please reload.' };
    if (this.status !== 'LOBBY') return { success: false, error: 'Round in progress!' };

    const cardId = Number(rawCardId);
    let cards = db.getActiveCards(userId) || [];
    
    if (cards.some(c => Number(c) === cardId)) {
      return this.handleDeselectCard(userId, cardId);
    }

    if (cards.length >= 4) return { success: false, error: 'Maximum 4 cards allowed per player!' };
    if (this.cardOwners.has(cardId)) return { success: false, error: 'Card already taken!' };

    let fundedBy: 'MAIN' | 'BONUS' = 'MAIN';
    const mainBal = db.getBalance(userId);
    const bonusBal = db.getBonusBalance(userId);

    if (preferredWallet === 'BONUS') {
      if (bonusBal >= this.cardPrice) {
        fundedBy = 'BONUS';
        db.setBonusBalance(userId, bonusBal - this.cardPrice);
        const { unlocked, unlockedAmount } = db.addWageringProgress(userId, this.cardPrice);

        if (unlocked && player.ws.readyState === WebSocket.OPEN) {
          player.ws.send(JSON.stringify({
            type: 'WAGERING_UNLOCKED',
            data: {
              message: `🎉 Milestone reached! ${unlockedAmount} ETB bonus has been transferred to your Main Cash Balance.`,
              newMainBalance: db.getBalance(userId),
              newBonusBalance: db.getBonusBalance(userId)
            }
          }));
        }
      } else if (mainBal >= this.cardPrice) {
        fundedBy = 'MAIN';
        db.setBalance(userId, mainBal - this.cardPrice);
      } else {
        return { success: false, error: 'Insufficient funds in both Bonus and Main balances' };
      }
    } else {
      if (mainBal < this.cardPrice) return { success: false, error: 'Insufficient Main Balance' };
      fundedBy = 'MAIN';
      db.setBalance(userId, mainBal - this.cardPrice);
    }

    this.cardOwners.set(cardId, userId);
    this.cardFunding.set(cardId, fundedBy);

    cards.push(cardId);
    db.setActiveCards(userId, cards);
    player.selectedCards = cards;
    this.totalPool += this.cardPrice;

    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(JSON.stringify({ type: 'CARD_PURCHASED', data: { cardId, fundedBy, mainBalance: db.getBalance(userId), bonusBalance: db.getBonusBalance(userId) } }));
      player.ws.send(JSON.stringify({ type: 'CARD_SELECTION_UPDATED', data: { selectedCards: cards, balance: db.getBalance(userId), totalPool: this.getPrizePool(), prizePool: this.getPrizePool(), takenCards: this.getAllTakenCards() } }));
    }

    this.broadcast({ type: 'POOL_UPDATED', data: { totalPool: this.getPrizePool(), prizePool: this.getPrizePool(), takenCards: this.getAllTakenCards() } });
    this.broadcastPlayerList();
    return { success: true };
  }

  public handleDeselectCard(userId: string, rawCardId: any): { success: boolean; error?: string } {
    const player = this.connectedClients.get(userId);
    if (!player) return { success: false, error: 'Session not found.' };

    const cardId = Number(rawCardId);
    const fundedBy = this.cardFunding.get(cardId) || 'MAIN';
    this.cardOwners.delete(cardId);
    this.cardFunding.delete(cardId);

    if (fundedBy === 'BONUS') {
      db.setBonusBalance(userId, db.getBonusBalance(userId) + this.cardPrice);
    } else {
      db.setBalance(userId, db.getBalance(userId) + this.cardPrice);
    }

    let cards = db.getActiveCards(userId) || [];
    cards = cards.filter(id => Number(id) !== cardId);
    db.setActiveCards(userId, cards);
    player.selectedCards = cards;
    this.totalPool = Math.max(0, this.totalPool - this.cardPrice);

    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(JSON.stringify({ type: 'CARD_REFUNDED', data: { cardId, mainBalance: db.getBalance(userId), bonusBalance: db.getBonusBalance(userId) } }));
      player.ws.send(JSON.stringify({ type: 'CARD_SELECTION_UPDATED', data: { selectedCards: cards, balance: db.getBalance(userId), totalPool: this.getPrizePool(), prizePool: this.getPrizePool(), takenCards: this.getAllTakenCards() } }));
    }

    this.broadcast({ type: 'POOL_UPDATED', data: { totalPool: this.getPrizePool(), prizePool: this.getPrizePool(), takenCards: this.getAllTakenCards() } });
    this.broadcastPlayerList();
    return { success: true };
  }

  // 🚨 FIX: Flawless, strict 2-player lobby loop
  public startLobbyTimer() {
    if (this.timer) clearInterval(this.timer);
    this.remainingTime = this.lobbyDuration;
    this.status = 'LOBBY';

    this.timer = setInterval(() => {
      // Strictly count unique humans who currently own cards in memory
      const activePlayers = new Set(this.cardOwners.values()).size;
      const requiredPlayers = Math.max(2, this.minCardsToStart);

      if (activePlayers >= requiredPlayers) {
        // We have enough players, tick the clock down!
        this.remainingTime--;
        this.broadcast({ type: 'TIMER_TICK', data: { remainingTime: this.remainingTime, status: 'COUNTDOWN' } });
        
        if (this.remainingTime <= 0) {
          clearInterval(this.timer!);
          this.startGame();
        }
      } else {
        // Not enough players. Freeze the clock at Max Time and wait.
        this.remainingTime = this.lobbyDuration;
        this.broadcast({ type: 'TIMER_TICK', data: { remainingTime: this.remainingTime, status: 'LOBBY' } });
      }
    }, 1000);
  }

  public startGame() {
    this.status = 'PLAYING';
    this.drawnNumbers = [];
    
    this.drawPile = Array.from({length: 75}, (_, i) => i + 1);
    for (let i = this.drawPile.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.drawPile[i], this.drawPile[j]] = [this.drawPile[j], this.drawPile[i]];
    }

    const settings = db.getSettings();
    const calloutSpeed = Number(settings.ballCalloutSpeed) || 3000;

    this.broadcast({ type: 'GAME_STARTED', data: { totalPool: this.getPrizePool(), prizePool: this.getPrizePool(), drawnNumbers: this.drawnNumbers } });
    this.callNextNumber();

    this.gameInterval = setInterval(() => {
      this.callNextNumber();
    }, calloutSpeed);
  }

  private callNextNumber() {
    if (this.drawPile.length === 0) {
        if (this.gameInterval) clearInterval(this.gameInterval);
        this.resetToLobby(true);
        return;
    }
    const nextNum = this.drawPile.pop()!;
    this.drawnNumbers.push(nextNum);
    this.broadcast({ type: 'NUMBER_DRAWN', data: { number: nextNum, drawnNumbers: this.drawnNumbers } });
  }

  public claimBingo(userId: string, winningCardIds: number[]) {
    if (this.status !== 'PLAYING') return;
    const player = this.connectedClients.get(userId);
    if (!player) return;

    this.status = 'ENDED';
    if (this.gameInterval) clearInterval(this.gameInterval);
    
    const takePercentage = Number(db.getSettings().systemPercentage) || 0;
    const houseCut = Number(this.totalPool) * (takePercentage / 100);
    const winAmount = Number(this.totalPool) - houseCut;

    db.addHouseProfit(houseCut);
    
    const winningCardId = winningCardIds[0];
    const fundingSource = this.cardFunding.get(winningCardId) || 'MAIN';

    if (fundingSource === 'BONUS') {
      db.addBonusWinnings(userId, winAmount);
    } else {
      db.setBalance(userId, db.getBalance(userId) + winAmount);
    }

    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(JSON.stringify({ type: 'BALANCE_UPDATED', data: { balance: db.getBalance(userId), mainBalance: db.getBalance(userId), bonusBalance: db.getBonusBalance(userId) } }));
    }

    this.broadcast({ type: 'GAME_OVER', data: { winnerName: player.username, winAmount, winningCards: winningCardIds } });
    setTimeout(() => this.resetToLobby(true), 8000);
  }

  public resetToLobby(hardReset: boolean = true) {
    if (this.gameInterval) clearInterval(this.gameInterval);
    if (hardReset) {
      this.totalPool = 0;
      this.drawnNumbers = [];
      this.drawPile = [];
      this.cardFunding.clear();
      this.cardOwners.clear();
      db.clearAllActiveCards();
      this.connectedClients.forEach(p => p.selectedCards = []);
    }
    this.startLobbyTimer();
    this.broadcast({ type: 'ROOM_RESET', data: { remainingTime: this.lobbyDuration, cardPrice: this.cardPrice, hardReset } });
  }

  public broadcast(message: any) {
    const payload = JSON.stringify(message);
    this.connectedClients.forEach(p => { if (p.ws.readyState === WebSocket.OPEN) p.ws.send(payload); });
  }

  public broadcastPlayerList() {
    const players = Array.from(this.connectedClients.values()).map(p => ({
      id: p.userId, username: p.username, balance: db.getBalance(p.userId), cards: db.getActiveCards(p.userId).length
    }));
    this.broadcast({ type: 'PLAYERS_UPDATED', data: { players } });
  }
}