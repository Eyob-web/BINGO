import { WebSocket } from 'ws';
import { db } from '../store';

export interface PlayerSession {
  userId: string;
  username: string;
  ws: WebSocket;
}

export class BingoRoom {
  public roomId: string;
  public status: 'LOBBY' | 'IN_GAME' = 'LOBBY';
  public connectedClients: Map<string, PlayerSession> = new Map();
  
  // Game State
  public totalPool: number = 0;
  public drawnNumbers: number[] = [];
  public availableNumbers: number[] = [];
  
  // Smart Wallet Mapping
  public cardFunding: Map<number, 'MAIN' | 'BONUS'> = new Map();
  public cardOwners: Map<number, string> = new Map();

  // Settings
  public cardPrice: number = 10;
  public lobbyDuration: number = 60;
  public minCardsToStart: number = 2;
  public systemPercentage: number = 10;
  public ballCalloutSpeed: number = 3000;
  
  // Timers
  public remainingTime: number = 60;
  private lobbyTimer: NodeJS.Timeout | null = null;
  private gameTimer: NodeJS.Timeout | null = null;

  constructor(roomId: string) {
    this.roomId = roomId;
    this.loadSettings();
    this.startLobbyLoop();
  }

  // --- NEW: Dynamic Math Getters ---
  private get netPool(): number {
    const cut = this.totalPool * (this.systemPercentage / 100);
    return this.totalPool - cut;
  }

  private get lockedCardsList() {
    return Array.from(this.cardOwners.entries()).map(([cardId, userId]) => ({
      cardId: Number(cardId),
      userId,
      username: this.connectedClients.get(userId)?.username || 'Player'
    }));
  }

  private loadSettings() {
    const s = db.getSettings();
    if (s) {
      this.cardPrice = Number(s.cardPrice) || 10;
      this.lobbyDuration = Number(s.lobbyDuration) || 60;
      this.minCardsToStart = Number(s.minCardsToStart) || 2;
      this.systemPercentage = Number(s.systemPercentage) || 10;
      this.ballCalloutSpeed = Number(s.ballCalloutSpeed) || 3000;
    }
    this.remainingTime = this.lobbyDuration;
  }

  public updateConfig(lobbyDuration: number, cardPrice: number, minCardsToStart: number, systemPercentage: number, ballCalloutSpeed: number) {
    db.saveSettings(lobbyDuration, cardPrice, minCardsToStart, systemPercentage, ballCalloutSpeed);
    this.loadSettings();
    this.broadcast({ type: 'CONFIG_UPDATED', data: { cardPrice: this.cardPrice } });
  }

  // --- PLAYER MANAGEMENT ---
  public handlePlayerJoin(userId: string, username: string, ws: WebSocket) {
    this.connectedClients.set(userId, { userId, username, ws });
    
    ws.send(JSON.stringify({
      type: 'ROOM_STATE',
      data: {
        status: this.status,
        remainingTime: this.remainingTime,
        totalPool: this.netPool,
        drawnNumbers: this.drawnNumbers,
        cardPrice: this.cardPrice,
        lockedCards: this.lockedCardsList,
        activePlayers: this.connectedClients.size
      }
    }));
  }

  public removePlayer(userId: string) {
    this.connectedClients.delete(userId);
  }

  private broadcast(message: any) {
    const msgString = JSON.stringify(message);
    this.connectedClients.forEach(client => {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(msgString);
      }
    });
  }

  // --- SMART WALLET: CARD REFUND / UNDO ---
  public handleDeselectCard(userId: string, cardId: number): { success: boolean; error?: string } {
    if (this.status !== 'LOBBY') return { success: false, error: 'Cannot refund after game starts' };
    if (this.cardOwners.get(cardId) !== userId) return { success: false, error: 'You do not own this card' };

    const fundedBy = this.cardFunding.get(cardId);
    this.cardOwners.delete(cardId);
    this.cardFunding.delete(cardId);

    // Refund the correct wallet
    if (fundedBy === 'BONUS') {
      const currentBonus = db.getBonusBalance(userId);
      db.setBonusBalance(userId, currentBonus + this.cardPrice);
    } else {
      const currentMain = db.getBalance(userId);
      db.setBalance(userId, currentMain + this.cardPrice);
    }

    const userCards = db.getActiveCards(userId);
    db.setActiveCards(userId, userCards.filter(id => id !== cardId));

    this.totalPool -= this.cardPrice;

    this.broadcast({ type: 'POOL_UPDATED', data: { totalPool: this.netPool, lockedCards: this.lockedCardsList } });
    
    const playerSession = this.connectedClients.get(userId);
    if (playerSession && playerSession.ws.readyState === WebSocket.OPEN) {
      playerSession.ws.send(JSON.stringify({
        type: 'CARD_REFUNDED',
        data: { cardId, mainBalance: db.getBalance(userId), bonusBalance: db.getBonusBalance(userId) }
      }));
    }

    return { success: true };
  }

  // --- SMART WALLET: CARD SELECTION ---
  public handleSelectCard(userId: string, cardId: number, preferredWallet: 'MAIN' | 'BONUS' = 'MAIN'): { success: boolean; error?: string } {
    if (this.status !== 'LOBBY') return { success: false, error: 'Cannot purchase cards after the game has started' };
    if (this.cardOwners.has(cardId)) return { success: false, error: 'Card already selected by another player' };

    let fundedBy: 'MAIN' | 'BONUS' = 'MAIN';
    const mainBal = db.getBalance(userId);
    const bonusBal = db.getBonusBalance(userId);

    if (preferredWallet === 'BONUS') {
      if (bonusBal >= this.cardPrice) {
        fundedBy = 'BONUS';
        db.setBonusBalance(userId, bonusBal - this.cardPrice);
        const { unlocked, unlockedAmount } = db.addWageringProgress(userId, this.cardPrice);

        if (unlocked) {
          const session = this.connectedClients.get(userId);
          if (session && session.ws.readyState === WebSocket.OPEN) {
            session.ws.send(JSON.stringify({
              type: 'WAGERING_UNLOCKED',
              data: {
                message: `🎉 Milestone reached! ${unlockedAmount} ETB bonus has been transferred to your Main Cash Balance.`,
                newMainBalance: db.getBalance(userId),
                newBonusBalance: db.getBonusBalance(userId)
              }
            }));
          }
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

    const userCards = db.getActiveCards(userId);
    userCards.push(cardId);
    db.setActiveCards(userId, userCards);

    this.totalPool += this.cardPrice;

    const buyer = this.connectedClients.get(userId);
    if (buyer && buyer.ws.readyState === WebSocket.OPEN) {
      buyer.ws.send(JSON.stringify({
        type: 'CARD_PURCHASED',
        data: { cardId, fundedBy, mainBalance: db.getBalance(userId), bonusBalance: db.getBonusBalance(userId) }
      }));
    }

    this.broadcast({ type: 'POOL_UPDATED', data: { totalPool: this.netPool, lockedCards: this.lockedCardsList } });
    return { success: true };
  }

  // --- 🚨 GAME ENGINE: 2-PLAYER START LOGIC 🚨 ---
  private startLobbyLoop() {
    if (this.lobbyTimer) clearInterval(this.lobbyTimer);
    this.status = 'LOBBY';
    this.remainingTime = this.lobbyDuration;
    
    this.lobbyTimer = setInterval(() => {
      // 1. Count Unique Humans who actually bought cards
      const uniqueHumans = new Set(this.cardOwners.values());
      
      // 2. If 2 or more players have cards, tick down the clock
      if (uniqueHumans.size >= this.minCardsToStart) {
        this.remainingTime--;
        this.broadcast({ 
          type: 'LOBBY_TICK', 
          data: { remainingTime: this.remainingTime, totalPool: this.netPool, status: 'COUNTDOWN', lockedCards: this.lockedCardsList } 
        });

        if (this.remainingTime <= 0) {
          this.startGame();
        }
      } else {
        // 3. If less than 2 players, reset to 60s and pause
        this.remainingTime = this.lobbyDuration;
        this.broadcast({ 
          type: 'LOBBY_TICK', 
          data: { remainingTime: this.remainingTime, totalPool: this.netPool, status: 'LOBBY', lockedCards: this.lockedCardsList } 
        });
      }
    }, 1000);
  }

  private startGame() {
    if (this.lobbyTimer) clearInterval(this.lobbyTimer);
    this.status = 'IN_GAME';
    this.drawnNumbers = [];
    
    this.availableNumbers = Array.from({ length: 75 }, (_, i) => i + 1);
    for (let i = this.availableNumbers.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.availableNumbers[i], this.availableNumbers[j]] = [this.availableNumbers[j], this.availableNumbers[i]];
    }

    this.broadcast({ type: 'GAME_STARTED', data: { totalPool: this.netPool } });

    this.gameTimer = setInterval(() => {
      this.callNextNumber();
    }, this.ballCalloutSpeed);
  }

  private callNextNumber() {
    if (this.availableNumbers.length === 0) {
      if (this.gameTimer) clearInterval(this.gameTimer);
      this.broadcast({ type: 'GAME_OVER_NO_WINNER', data: { message: "All numbers drawn with no BINGO." } });
      setTimeout(() => this.resetToLobby(true), 5000);
      return;
    }

    const nextNumber = this.availableNumbers.pop()!;
    this.drawnNumbers.push(nextNumber);

    this.broadcast({ 
      type: 'BALL_DRAWN', 
      data: { number: nextNumber, history: this.drawnNumbers } 
    });
  }

  // --- WIN RESOLUTION ---
  public claimBingo(userId: string, claimedCardIds: number[]) {
    if (this.status !== 'IN_GAME' || claimedCardIds.length === 0) return;
    if (this.gameTimer) clearInterval(this.gameTimer);

    const winningCardId = claimedCardIds[0];
    const grossPrize = this.totalPool;
    const houseCut = grossPrize * (this.systemPercentage / 100);
    const netPrize = grossPrize - houseCut;

    db.addHouseProfit(houseCut);
    this.resolveWinner(userId, winningCardId, netPrize);

    setTimeout(() => { this.resetToLobby(true); }, 10000);
  }

  public resolveWinner(winnerId: string, winningCardId: number, prizeAmount: number): void {
    const fundingSource = this.cardFunding.get(winningCardId) || 'MAIN';
    const winnerUsername = this.connectedClients.get(winnerId)?.username || 'Player';

    if (fundingSource === 'BONUS') db.addBonusWinnings(winnerId, prizeAmount);
    else db.setBalance(winnerId, db.getBalance(winnerId) + prizeAmount);

    const winnerSession = this.connectedClients.get(winnerId);
    if (winnerSession && winnerSession.ws.readyState === WebSocket.OPEN) {
      winnerSession.ws.send(JSON.stringify({
        type: 'BALANCE_UPDATED',
        data: { mainBalance: db.getBalance(winnerId), bonusBalance: db.getBonusBalance(winnerId) }
      }));
    }

    this.broadcast({
      type: 'ROUND_WIN',
      data: { winnerId, username: winnerUsername, cardId: winningCardId, amount: prizeAmount, walletCredited: fundingSource }
    });
  }

  public resetToLobby(clearCards: boolean = true): void {
    if (this.gameTimer) clearInterval(this.gameTimer);
    if (clearCards) {
      this.cardFunding.clear();
      this.cardOwners.clear();
      db.clearAllActiveCards();
    }
    
    this.totalPool = 0;
    this.drawnNumbers = [];
    this.availableNumbers = [];
    this.status = 'LOBBY';
    
    this.loadSettings();
    this.startLobbyLoop();
  }
}