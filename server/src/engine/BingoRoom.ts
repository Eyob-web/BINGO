// server/src/engine/BingoRoom.ts
import { WebSocket } from 'ws';
import { db } from '../store';

export interface ConnectedPlayer {
  userId: number;
  username: string;
  ws: WebSocket;
  balance: number;
  selectedCards: number[];
}

export class BingoRoom {
  public id: string;
  public status: 'LOBBY' | 'PLAYING' | 'ENDED' = 'LOBBY';
  public connectedClients: Map<number, ConnectedPlayer> = new Map();
  public totalPool: number = 0;
  public cardPrice: number = 10;
  public lobbyDuration: number = 60;
  public remainingTime: number = 60;
  public calledNumbers: number[] = [];
  private timer: NodeJS.Timeout | null = null;

  constructor(id: string) {
    this.id = id;
    const settings = db.getSettings();
    this.lobbyDuration = settings.lobbyDuration || 60;
    this.cardPrice = settings.cardPrice || 10;
    this.remainingTime = this.lobbyDuration;
    this.startLobbyTimer();
  }

  public updateConfig(config: { lobbyDuration?: number; cardPrice?: number }) {
    if (config.lobbyDuration !== undefined && !isNaN(config.lobbyDuration)) {
      this.lobbyDuration = Math.max(10, Number(config.lobbyDuration));
      if (this.status === 'LOBBY') {
        this.remainingTime = this.lobbyDuration;
      }
    }
    if (config.cardPrice !== undefined && !isNaN(config.cardPrice)) {
      this.cardPrice = Math.max(1, Number(config.cardPrice));
    }

    db.saveSettings(this.lobbyDuration, this.cardPrice);

    this.broadcast({
      type: 'ROOM_CONFIG_UPDATED',
      data: {
        cardPrice: this.cardPrice,
        lobbyDuration: this.lobbyDuration,
        remainingTime: this.remainingTime,
      },
    });
  }

  public handlePlayerJoin(userId: number, username: string, ws: WebSocket) {
    const currentBalance = db.getBalance(userId);
    const existing = this.connectedClients.get(userId);
    const selectedCards = existing ? existing.selectedCards : [];

    const cleanName = username && username.trim() !== '' ? username.trim() : `Player_${userId}`;

    this.connectedClients.set(userId, {
      userId,
      username: cleanName,
      ws,
      balance: currentBalance,
      selectedCards,
    });

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'ROOM_STATE',
          data: {
            roomId: this.id,
            status: this.status,
            remainingTime: this.remainingTime,
            cardPrice: this.cardPrice,
            totalPool: this.totalPool,
            selectedCards,
            balance: currentBalance,
            username: cleanName,
          },
        })
      );
    }

    this.broadcastPlayerList();
  }

  public removePlayer(userId: number) {
    this.connectedClients.delete(userId);
    this.broadcastPlayerList();
  }

  public handleSelectCard(userId: number, cardId: number): { success: boolean; error?: string } {
    const player = this.connectedClients.get(userId);
    if (!player) return { success: false, error: 'Player session not found' };

    if (this.status !== 'LOBBY') {
      return { success: false, error: 'Round already started, please wait for next lobby.' };
    }

    const currentBalance = db.getBalance(userId);
    const cardIndex = player.selectedCards.indexOf(cardId);

    if (cardIndex > -1) {
      // Unselect card & refund
      player.selectedCards.splice(cardIndex, 1);
      const newBal = currentBalance + this.cardPrice;
      db.setBalance(userId, newBal);
      player.balance = newBal;
      this.totalPool = Math.max(0, this.totalPool - this.cardPrice);
    } else {
      // Select card & deduct
      if (currentBalance < this.cardPrice) {
        return { success: false, error: 'Insufficient balance to pick this card!' };
      }
      const newBal = currentBalance - this.cardPrice;
      db.setBalance(userId, newBal);
      player.balance = newBal;
      player.selectedCards.push(cardId);
      this.totalPool += this.cardPrice;
    }

    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(
        JSON.stringify({
          type: 'CARD_SELECTION_UPDATED',
          data: {
            cardId,
            selectedCards: player.selectedCards,
            balance: player.balance,
            totalPool: this.totalPool,
          },
        })
      );
    }

    this.broadcast({
      type: 'POOL_UPDATED',
      data: { totalPool: this.totalPool },
    });

    this.broadcastPlayerList();
    return { success: true };
  }

  public startLobbyTimer() {
    if (this.timer) clearInterval(this.timer);
    this.remainingTime = this.lobbyDuration;
    this.status = 'LOBBY';

    this.timer = setInterval(() => {
      this.remainingTime--;
      this.broadcast({
        type: 'TIMER_TICK',
        data: { remainingTime: this.remainingTime, status: this.status },
      });

      if (this.remainingTime <= 0) {
        clearInterval(this.timer!);
        this.startGame();
      }
    }, 1000);
  }

  public startGame() {
    this.status = 'PLAYING';
    this.broadcast({
      type: 'GAME_STARTED',
      data: { totalPool: this.totalPool },
    });

    // Auto reset back to lobby after 35 seconds of play
    setTimeout(() => {
      this.resetToLobby();
    }, 35000);
  }

  public resetToLobby() {
    this.totalPool = 0;
    this.calledNumbers = [];
    this.connectedClients.forEach((p) => {
      p.selectedCards = [];
    });
    this.startLobbyTimer();
    this.broadcast({
      type: 'ROOM_RESET',
      data: { remainingTime: this.lobbyDuration, cardPrice: this.cardPrice },
    });
  }

  public broadcast(message: any) {
    const payload = JSON.stringify(message);
    this.connectedClients.forEach((p) => {
      if (p.ws.readyState === WebSocket.OPEN) {
        p.ws.send(payload);
      }
    });
  }

  public broadcastPlayerList() {
    const list = Array.from(this.connectedClients.values()).map((p) => ({
      userId: p.userId,
      username: p.username,
      balance: db.getBalance(p.userId),
      cardCount: p.selectedCards.length,
    }));
    this.broadcast({
      type: 'PLAYERS_UPDATED',
      data: { players: list },
    });
  }
}