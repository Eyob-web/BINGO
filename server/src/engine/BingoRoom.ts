// server/src/engine/BingoRoom.ts
import { WebSocket } from 'ws';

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
    this.startLobbyTimer();
  }

  public updateConfig(config: { lobbyDuration?: number; cardPrice?: number }) {
    if (config.lobbyDuration !== undefined && !isNaN(config.lobbyDuration)) {
      this.lobbyDuration = Number(config.lobbyDuration);
      if (this.status === 'LOBBY') {
        this.remainingTime = this.lobbyDuration;
      }
    }
    if (config.cardPrice !== undefined && !isNaN(config.cardPrice)) {
      this.cardPrice = Number(config.cardPrice);
    }
    this.broadcast({
      type: 'ROOM_CONFIG_UPDATED',
      data: {
        cardPrice: this.cardPrice,
        lobbyDuration: this.lobbyDuration,
        remainingTime: this.remainingTime,
      },
    });
  }

  public handlePlayerJoin(userId: number, username: string, ws: WebSocket, balance: number) {
    const existing = this.connectedClients.get(userId);
    const selectedCards = existing ? existing.selectedCards : [];

    const cleanUsername = username && username.trim() !== '' ? username.trim() : `Player_${userId}`;

    this.connectedClients.set(userId, {
      userId,
      username: cleanUsername,
      ws,
      balance,
      selectedCards,
    });

    // Send full current room state directly to this player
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
            balance,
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
    if (!player) return { success: false, error: 'Player not found' };

    if (this.status !== 'LOBBY') {
      return { success: false, error: 'Round is already in progress' };
    }

    const cardIndex = player.selectedCards.indexOf(cardId);

    if (cardIndex > -1) {
      // Deselect card: refund stake
      player.selectedCards.splice(cardIndex, 1);
      player.balance += this.cardPrice;
      this.totalPool = Math.max(0, this.totalPool - this.cardPrice);
    } else {
      // Select card: check balance
      if (player.balance < this.cardPrice) {
        return { success: false, error: 'Insufficient balance to select card' };
      }
      player.balance -= this.cardPrice;
      player.selectedCards.push(cardId);
      this.totalPool += this.cardPrice;
    }

    // Acknowledge update back to the player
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

    // Broadcast updated total pool & player list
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
      balance: p.balance,
      cardCount: p.selectedCards.length,
    }));
    this.broadcast({
      type: 'PLAYERS_UPDATED',
      data: { players: list },
    });
  }
}