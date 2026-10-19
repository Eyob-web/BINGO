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
  
  private drawPile: number[] = [];
  private timer: NodeJS.Timeout | null = null;
  private gameInterval: NodeJS.Timeout | null = null;

  constructor(id: string) {
    this.id = id;
    const settings = db.getSettings();
    this.lobbyDuration = settings.lobbyDuration || 60;
    this.cardPrice = settings.cardPrice || 10;
    this.minCardsToStart = settings.minCardsToStart || 2;
    this.totalPool = db.getAllActiveCardsCount() * this.cardPrice;
    this.startLobbyTimer();
  }

  public getPrizePool(): number {
    const takePercentage = db.getSettings().systemPercentage || 0;
    return this.totalPool * (1 - (takePercentage / 100));
  }

  public getAllTakenCards(): number[] {
    const allTaken = new Set<number>();
    this.connectedClients.forEach(p => {
      if (Array.isArray(p.selectedCards)) p.selectedCards.forEach(c => allTaken.add(c));
    });
    return Array.from(allTaken);
  }

  public updateConfig(lobbyDuration: number, cardPrice: number, minCardsToStart: number, systemPercentage: number, ballCalloutSpeed: number) {
    this.lobbyDuration = lobbyDuration;
    this.cardPrice = cardPrice;
    this.minCardsToStart = minCardsToStart;
    if (this.status === 'LOBBY') this.remainingTime = lobbyDuration;
    db.saveSettings(lobbyDuration, cardPrice, minCardsToStart, systemPercentage, ballCalloutSpeed);
    this.broadcast({ type: 'ROOM_CONFIG_UPDATED', data: { cardPrice, lobbyDuration, minCardsToStart, remainingTime: this.remainingTime } });
  }

  public handlePlayerJoin(userId: string, username: string, ws: WebSocket) {
    const balance = db.getBalance(userId);
    const selectedCards = db.getActiveCards(userId);
    this.connectedClients.set(userId, { userId, username, ws, selectedCards });
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ROOM_STATE', data: { status: this.status, remainingTime: this.remainingTime, cardPrice: this.cardPrice, totalPool: this.totalPool, prizePool: this.getPrizePool(), selectedCards, takenCards: this.getAllTakenCards(), drawnNumbers: this.drawnNumbers, balance } }));
    }
    this.broadcastPlayerList();
  }

  public removePlayer(userId: string) {
    this.connectedClients.delete(userId);
    this.broadcastPlayerList();
  }

  // 🚨 FIX: Added `walletType` parameter to satisfy server.ts, while maintaining the Strict Number Undo logic!
  public handleSelectCard(userId: string, cardId: number | string, walletType: string = 'MAIN'): { success: boolean; error?: string } {
    const player = this.connectedClients.get(userId);
    if (!player) return { success: false, error: 'Session not found. Please reload.' };
    if (this.status !== 'LOBBY') return { success: false, error: 'Round in progress!' };

    const currentBalance = db.getBalance(userId);
    let cards = db.getActiveCards(userId) || [];
    
    const targetCardId = Number(cardId);
    const cardIndex = cards.findIndex(c => Number(c) === targetCardId);
    let updatedBalance = currentBalance;

    if (cardIndex > -1) {
      cards.splice(cardIndex, 1);
      updatedBalance = currentBalance + this.cardPrice;
      this.totalPool = Math.max(0, this.totalPool - this.cardPrice);
    } else {
      if (cards.length >= 4) return { success: false, error: 'Maximum 4 cards allowed per player!' };
      if (currentBalance < this.cardPrice) return { success: false, error: 'Insufficient balance!' };
      if (this.getAllTakenCards().map(Number).includes(targetCardId)) return { success: false, error: 'Card already taken!' };

      updatedBalance = currentBalance - this.cardPrice;
      cards.push(targetCardId);
      this.totalPool += this.cardPrice;
    }

    db.setBalance(userId, updatedBalance);
    db.setActiveCards(userId, cards);
    player.selectedCards = cards;

    if (player.ws.readyState === WebSocket.OPEN) player.ws.send(JSON.stringify({ type: 'CARD_SELECTION_UPDATED', data: { selectedCards: cards, balance: updatedBalance, totalPool: this.totalPool, prizePool: this.getPrizePool(), takenCards: this.getAllTakenCards() } }));
    this.broadcast({ type: 'POOL_UPDATED', data: { totalPool: this.totalPool, prizePool: this.getPrizePool(), takenCards: this.getAllTakenCards() } });
    this.broadcastPlayerList();
    return { success: true };
  }

  public startLobbyTimer() {
    if (this.timer) clearInterval(this.timer);
    this.remainingTime = this.lobbyDuration;
    this.status = 'LOBBY';

    this.timer = setInterval(() => {
      this.remainingTime--;
      this.broadcast({ type: 'TIMER_TICK', data: { remainingTime: this.remainingTime, status: this.status } });
      
      if (this.remainingTime <= 0) {
        clearInterval(this.timer!);
        
        let activePlayersCount = 0;
        this.connectedClients.forEach(p => {
          if (p.selectedCards && p.selectedCards.length > 0) activePlayersCount++;
        });

        if (activePlayersCount < 2) {
          this.resetToLobby(false); 
        } else {
          this.startGame();
        }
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
    const calloutSpeed = settings.ballCalloutSpeed || 3000;

    this.broadcast({ type: 'GAME_STARTED', data: { totalPool: this.totalPool, prizePool: this.getPrizePool(), drawnNumbers: this.drawnNumbers } });
    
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
    
    const settings = db.getSettings();
    const takePercentage = settings.systemPercentage || 0;
    const houseCut = this.totalPool * (takePercentage / 100);
    const winAmount = this.totalPool - houseCut;

    db.addHouseProfit(houseCut);
    
    const newBalance = db.getBalance(userId) + winAmount;
    db.setBalance(userId, newBalance);
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(JSON.stringify({ type: 'BALANCE_UPDATED', data: { balance: newBalance } }));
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