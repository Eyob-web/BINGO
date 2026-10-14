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
  
  private timer: NodeJS.Timeout | null = null;
  private gameInterval: NodeJS.Timeout | null = null;

  constructor(id: string) {
    this.id = id;
    const settings = db.getSettings();
    this.lobbyDuration = settings.lobbyDuration || 60;
    this.cardPrice = settings.cardPrice || 10;
    this.minCardsToStart = settings.minCardsToStart || 2;
    
    const totalCardsBought = db.getAllActiveCardsCount();
    this.totalPool = totalCardsBought * this.cardPrice;

    this.startLobbyTimer();
  }

  public getAllTakenCards(): number[] {
    const allTaken = new Set<number>();
    this.connectedClients.forEach(p => {
      if (Array.isArray(p.selectedCards)) p.selectedCards.forEach(c => allTaken.add(c));
    });
    return Array.from(allTaken);
  }

  public updateConfig(lobbyDuration: number, cardPrice: number, minCardsToStart: number) {
    this.lobbyDuration = lobbyDuration;
    this.cardPrice = cardPrice;
    this.minCardsToStart = minCardsToStart;
    if (this.status === 'LOBBY') this.remainingTime = lobbyDuration;
    db.saveSettings(lobbyDuration, cardPrice, minCardsToStart);
    this.broadcast({ type: 'ROOM_CONFIG_UPDATED', data: { cardPrice, lobbyDuration, minCardsToStart, remainingTime: this.remainingTime } });
  }

  public handlePlayerJoin(userId: string, username: string, ws: WebSocket) {
    const balance = db.getBalance(userId);
    const selectedCards = db.getActiveCards(userId);
    this.connectedClients.set(userId, { userId, username, ws, selectedCards });
    
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'ROOM_STATE',
        data: { status: this.status, remainingTime: this.remainingTime, cardPrice: this.cardPrice, totalPool: this.totalPool, selectedCards, takenCards: this.getAllTakenCards(), drawnNumbers: this.drawnNumbers, balance }
      }));
    }
    this.broadcastPlayerList();
  }

  public removePlayer(userId: string) {
    this.connectedClients.delete(userId);
    this.broadcastPlayerList();
  }

  public handleSelectCard(userId: string, cardId: number): { success: boolean; error?: string } {
    const player = this.connectedClients.get(userId);
    if (!player) return { success: false, error: 'Session not found. Please reload.' };
    if (this.status !== 'LOBBY') return { success: false, error: 'Round in progress!' };

    const currentBalance = db.getBalance(userId);
    let cards = db.getActiveCards(userId);
    const cardIndex = cards.indexOf(cardId);
    let updatedBalance = currentBalance;

    if (cardIndex > -1) {
      // Removing a card
      cards.splice(cardIndex, 1);
      updatedBalance = currentBalance + this.cardPrice;
      this.totalPool = Math.max(0, this.totalPool - this.cardPrice);
    } else {
      // THIS FIXES THE LIMIT ON THE BACKEND
      if (cards.length >= 4) return { success: false, error: 'Maximum 4 cards allowed per player!' };
      if (currentBalance < this.cardPrice) return { success: false, error: 'Insufficient balance!' };
      
      const taken = this.getAllTakenCards();
      if (taken.includes(cardId)) return { success: false, error: 'Card already taken by another player!' };

      updatedBalance = currentBalance - this.cardPrice;
      cards.push(cardId);
      this.totalPool += this.cardPrice;
    }

    db.setBalance(userId, updatedBalance);
    db.setActiveCards(userId, cards);
    player.selectedCards = cards;

    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(JSON.stringify({ type: 'CARD_SELECTION_UPDATED', data: { selectedCards: cards, balance: updatedBalance, totalPool: this.totalPool, takenCards: this.getAllTakenCards() } }));
    }
    this.broadcast({ type: 'POOL_UPDATED', data: { totalPool: this.totalPool, takenCards: this.getAllTakenCards() } });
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
        const totalCardsBought = db.getAllActiveCardsCount();

        if (totalCardsBought < this.minCardsToStart) {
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
    this.broadcast({ type: 'GAME_STARTED', data: { totalPool: this.totalPool, drawnNumbers: this.drawnNumbers } });
    
    let count = 0;
    this.gameInterval = setInterval(() => {
      let nextNum = Math.floor(Math.random() * 75) + 1;
      while(this.drawnNumbers.includes(nextNum) && this.drawnNumbers.length < 75) {
          nextNum = Math.floor(Math.random() * 75) + 1;
      }
      if (this.drawnNumbers.length < 75) this.drawnNumbers.push(nextNum);
      
      this.broadcast({ type: 'NUMBER_DRAWN', data: { number: nextNum, drawnNumbers: this.drawnNumbers } });
      count++;
      
      if (count >= 30) {
         clearInterval(this.gameInterval!);
         this.resetToLobby(true);
      }
    }, 1500);
  }

  public resetToLobby(hardReset: boolean = true) {
    if (this.gameInterval) clearInterval(this.gameInterval);
    if (hardReset) {
      this.totalPool = 0;
      this.drawnNumbers = [];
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