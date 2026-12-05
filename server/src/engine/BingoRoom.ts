import { WebSocket } from 'ws';
import { db } from '../store';

export interface ConnectedPlayer {
  userId: string;
  username: string;
  ws: WebSocket;
  selectedCards: number[];
}

export interface RoomBot {
  id: string;
  username: string;
  cards: number[];
  balance: number;
}

interface PendingWinner {
  userId: string;
  username: string;
  winningCardIds: number[];
}

const SYSTEM_BOT_NAMES = [
  'Abebe_T', 'Dawit_K', 'Selam_21', 'Yonas_M',
  'Biniyam_G', 'Hana_B', 'Kaleb_99', 'Mekdes_A',
  'Natnael_7', 'Tinsae_W', 'Bereket_S', 'Elias_10',
  'Henok_G', 'Meron_S', 'Robel_19', 'Tsedey_M',
  'Sami_B', 'Lidya_K', 'Nahom_T', 'Bethlehem_A'
];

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

  public systemWinEnabled: boolean = false;
  public botCount: number = 0;
  public botWinInterval: number = 10;
  public gamesPlayedCount: number = 0;
  private systemWinTargetBalls: number = 15;

  public systemBots: RoomBot[] = [];
  public systemBotPoolContribution: number = 0;

  private pendingWinners: Map<string, PendingWinner> = new Map();
  private claimResolutionTimer: NodeJS.Timeout | null = null;

  private drawPile: number[] = [];
  private timer: NodeJS.Timeout | null = null;
  private gameInterval: NodeJS.Timeout | null = null;

  constructor(id: string) {
    this.id = id;
    const settings = (db.getSettings() || {}) as any;
    this.lobbyDuration = settings.lobbyDuration || 60;
    this.cardPrice = settings.cardPrice || 10;
    this.minCardsToStart = Math.max(2, Number(settings.minCardsToStart) || 2);
    if (typeof settings.systemWinEnabled === 'boolean') {
      this.systemWinEnabled = settings.systemWinEnabled;
    }
    if (settings.botCount !== undefined) {
      this.botCount = Math.min(10, Math.max(0, Math.floor(Number(settings.botCount) || 0)));
    }
    if (settings.botWinInterval !== undefined) {
      this.botWinInterval = Math.max(0, Math.floor(Number(settings.botWinInterval) || 0));
    }
    this.recalculatePool();
    this.startLobbyTimer();
  }

  public hasPendingWithdrawal(userId: string): boolean {
    const txs = db.getTransactions() || [];
    return txs.some(
      (t: any) =>
        String(t.userId) === String(userId) &&
        t.type === 'WITHDRAW' &&
        t.status === 'PENDING'
    );
  }

  public setSystemWin(enabled: boolean) {
    this.systemWinEnabled = Boolean(enabled);
    this.syncSystemBotParticipation();
  }

  public setBotConfig(botCount: number, botWinInterval: number) {
    this.botCount = Math.min(10, Math.max(0, Math.floor(Number(botCount) || 0)));
    this.botWinInterval = Math.max(0, Math.floor(Number(botWinInterval) || 0));
    this.syncSystemBotParticipation();
  }

  public isSystemWinRound(): boolean {
    if (this.systemWinEnabled) return true;
    const interval = Math.max(0, Math.floor(Number(this.botWinInterval) || 0));
    if (interval <= 0) return false;
    const targetGameNumber = this.status === 'LOBBY' ? this.gamesPlayedCount + 1 : this.gamesPlayedCount;
    return targetGameNumber > 0 && targetGameNumber % interval === 0;
  }

  public hasRealPlayersInRound(): boolean {
    let count = 0;
    this.connectedClients.forEach((p: ConnectedPlayer) => {
      if (Array.isArray(p.selectedCards) && p.selectedCards.length > 0) {
        count++;
      }
    });
    return count > 0;
  }

  public getRealTakenCards(): number[] {
    const realTaken = new Set<number>();
    this.connectedClients.forEach((p: ConnectedPlayer) => {
      if (Array.isArray(p.selectedCards)) {
        p.selectedCards.forEach((c: number) => realTaken.add(Number(c)));
      }
    });
    return Array.from(realTaken);
  }

  public getBotTakenCards(): number[] {
    const botTaken = new Set<number>();
    this.systemBots.forEach(bot => {
      bot.cards.forEach(c => botTaken.add(Number(c)));
    });
    return Array.from(botTaken);
  }

  public getAllTakenCards(): number[] {
    const allTaken = new Set<number>([...this.getRealTakenCards(), ...this.getBotTakenCards()]);
    return Array.from(allTaken);
  }

  private recalculatePool() {
    const realCardsCount = this.getRealTakenCards().length;
    const botCardsCount = this.getBotTakenCards().length;
    this.systemBotPoolContribution = botCardsCount * this.cardPrice;
    this.totalPool = realCardsCount * this.cardPrice + this.systemBotPoolContribution;
  }

  private pickFreeCardId(takenSet: Set<number>): number {
    let candidate = Math.floor(Math.random() * 100) + 1;
    let attempts = 0;
    while (takenSet.has(candidate) && attempts < 100) {
      candidate = (candidate % 100) + 1;
      attempts++;
    }
    return candidate;
  }

  private syncSystemBotParticipation() {
    const desiredBots = Math.min(10, Math.max(this.botCount, this.isSystemWinRound() ? 1 : 0));

    if (desiredBots === 0) {
      if (this.status === 'LOBBY') {
        this.systemBots = [];
      }
    } else if (this.status === 'LOBBY') {
      const realTaken = new Set<number>(this.getRealTakenCards());

      const validBots: RoomBot[] = [];
      const usedCards = new Set<number>(realTaken);
      const usedNames = new Set<string>(
        Array.from(this.connectedClients.values()).map((p: ConnectedPlayer) => p.username)
      );

      for (const bot of this.systemBots) {
        if (validBots.length >= desiredBots) break;
        const cleanCards = bot.cards.filter(c => !usedCards.has(c));
        if (cleanCards.length === 0) {
          const newCard = this.pickFreeCardId(usedCards);
          cleanCards.push(newCard);
        }
        cleanCards.forEach(c => usedCards.add(c));
        usedNames.add(bot.username);
        validBots.push({
          ...bot,
          cards: cleanCards,
          balance: this.cardPrice * (Math.floor(Math.random() * 15) + 5)
        });
      }

      while (validBots.length < desiredBots) {
        const availableNames = SYSTEM_BOT_NAMES.filter(n => !usedNames.has(n));
        const namePool = availableNames.length > 0 ? availableNames : SYSTEM_BOT_NAMES;
        const chosenName = namePool[Math.floor(Math.random() * namePool.length)];
        usedNames.add(chosenName);

        const cardId = this.pickFreeCardId(usedCards);
        usedCards.add(cardId);

        validBots.push({
          id: `system_bot_${validBots.length + 1}_${Date.now().toString().slice(-4)}`,
          username: chosenName,
          cards: [cardId],
          balance: this.cardPrice * (Math.floor(Math.random() * 15) + 5)
        });
      }

      this.systemBots = validBots;
    } else if (this.status === 'PLAYING' && this.isSystemWinRound() && this.systemBots.length === 0) {
      const usedCards = new Set<number>(this.getRealTakenCards());
      const cardId = this.pickFreeCardId(usedCards);
      const chosenName = SYSTEM_BOT_NAMES[Math.floor(Math.random() * SYSTEM_BOT_NAMES.length)];
      this.systemBots = [
        {
          id: `system_bot_1_${Date.now().toString().slice(-4)}`,
          username: chosenName,
          cards: [cardId],
          balance: this.cardPrice * 12
        }
      ];
    }

    this.recalculatePool();
    const netWin = this.getPrizePool();
    this.broadcast({
      type: 'POOL_UPDATED',
      data: {
        totalPool: netWin,
        prizePool: netWin,
        takenCards: this.getAllTakenCards()
      }
    });
    this.broadcastPlayerList();
  }

  public getPrizePool(): number {
    const takePercentage = db.getSettings().systemPercentage || 0;
    return Number((this.totalPool * (1 - takePercentage / 100)).toFixed(2));
  }

  public updateConfig(
    lobbyDuration: number,
    cardPrice: number,
    minCardsToStart: number,
    systemPercentage: number,
    ballCalloutSpeed: number,
    systemWinEnabled?: boolean,
    botCount?: number,
    botWinInterval?: number
  ) {
    this.lobbyDuration = lobbyDuration;
    this.cardPrice = cardPrice;
    this.minCardsToStart = Math.max(2, Number(minCardsToStart) || 2);
    if (typeof systemWinEnabled === 'boolean') {
      this.systemWinEnabled = systemWinEnabled;
    }
    if (botCount !== undefined) {
      this.botCount = Math.min(10, Math.max(0, Math.floor(Number(botCount) || 0)));
    }
    if (botWinInterval !== undefined) {
      this.botWinInterval = Math.max(0, Math.floor(Number(botWinInterval) || 0));
    }
    if (this.status === 'LOBBY') {
      this.remainingTime = lobbyDuration;
    }
    db.saveSettings(
      lobbyDuration,
      cardPrice,
      this.minCardsToStart,
      systemPercentage,
      ballCalloutSpeed,
      undefined,
      undefined,
      {
        botCount: this.botCount,
        botWinInterval: this.botWinInterval
      }
    );
    this.syncSystemBotParticipation();

    const netWin = this.getPrizePool();
    this.broadcast({
      type: 'ROOM_CONFIG_UPDATED',
      data: {
        cardPrice,
        lobbyDuration,
        minCardsToStart: this.minCardsToStart,
        remainingTime: this.remainingTime,
        systemWinEnabled: this.systemWinEnabled,
        botCount: this.botCount,
        botWinInterval: this.botWinInterval,
        totalPool: netWin,
        prizePool: netWin,
        takenCards: this.getAllTakenCards()
      }
    });
  }

  public handlePlayerJoin(userId: string, username: string, ws: WebSocket) {
    const balance = db.getBalance(userId);
    const bonusBalance = db.getBonusBalance(userId);
    const selectedCards = db.getActiveCards(userId);
    this.connectedClients.set(userId, { userId, username, ws, selectedCards });
    this.syncSystemBotParticipation();

    if (ws.readyState === WebSocket.OPEN) {
      const netWin = this.getPrizePool();
      ws.send(
        JSON.stringify({
          type: 'ROOM_STATE',
          data: {
            status: this.status,
            remainingTime: this.remainingTime,
            cardPrice: this.cardPrice,
            totalPool: netWin,
            prizePool: netWin,
            selectedCards,
            takenCards: this.getAllTakenCards(),
            drawnNumbers: this.drawnNumbers,
            balance,
            mainBalance: balance,
            bonusBalance,
            accountLocked: this.hasPendingWithdrawal(userId)
          }
        })
      );
    }
    this.broadcastPlayerList();
  }

  public removePlayer(userId: string) {
    this.connectedClients.delete(userId);
    this.broadcastPlayerList();
  }

  public handleSelectCard(
    userId: string,
    cardId: number | string,
    walletType: string = 'MAIN'
  ): { success: boolean; error?: string } {
    const player = this.connectedClients.get(userId);
    if (!player) return { success: false, error: 'Session not found. Please reload.' };
    if (this.status !== 'LOBBY') return { success: false, error: 'Round in progress!' };

    if (this.hasPendingWithdrawal(userId)) {
      return {
        success: false,
        error:
          '🔒 Account Locked: You cannot buy cards while your withdrawal request is pending admin approval.\n\nወጪ ካዘዙ በኋላ ካርቴላ መግዛት አይችሉም'
      };
    }

    const targetCardId = Number(cardId);
    const cards = db.getActiveCards(userId) || [];
    const cardIndex = cards.findIndex((c: number) => Number(c) === targetCardId);

    // --- UNDO / REFUND ---
    if (cardIndex > -1) {
      cards.splice(cardIndex, 1);
      const fundedBy = this.cardFunding.get(targetCardId) || 'MAIN';
      this.cardFunding.delete(targetCardId);

      if (fundedBy === 'BONUS') {
        db.setBonusBalance(userId, db.getBonusBalance(userId) + this.cardPrice);
      } else {
        db.setBalance(userId, db.getBalance(userId) + this.cardPrice);
      }

      db.setActiveCards(userId, cards);
      player.selectedCards = cards;
      this.recalculatePool();

      const netWin = this.getPrizePool();
      const updatedMain = db.getBalance(userId);
      const updatedBonus = db.getBonusBalance(userId);

      if (player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(
          JSON.stringify({
            type: 'CARD_SELECTION_UPDATED',
            data: {
              selectedCards: cards,
              balance: updatedMain,
              mainBalance: updatedMain,
              bonusBalance: updatedBonus,
              totalPool: netWin,
              prizePool: netWin,
              takenCards: this.getAllTakenCards()
            }
          })
        );
        player.ws.send(
          JSON.stringify({
            type: 'BALANCE_UPDATED',
            data: { balance: updatedMain, mainBalance: updatedMain, bonusBalance: updatedBonus }
          })
        );
      }

      this.broadcast({
        type: 'POOL_UPDATED',
        data: { totalPool: netWin, prizePool: netWin, takenCards: this.getAllTakenCards() }
      });
      this.broadcastPlayerList();
      return { success: true };
    }

    // --- PURCHASE WITH SMART WALLET AUTO-FALLBACK ---
    if (cards.length >= 4) return { success: false, error: 'Maximum 4 cards allowed per player!' };
    if (this.getAllTakenCards().map(Number).includes(targetCardId)) {
      return { success: false, error: 'Card already taken!' };
    }

    const mainBal = db.getBalance(userId);
    const bonusBal = db.getBonusBalance(userId);
    const requestedWallet: 'MAIN' | 'BONUS' = walletType === 'BONUS' ? 'BONUS' : 'MAIN';

    let fundedBy: 'MAIN' | 'BONUS' = requestedWallet;
    let switchedWallet = false;

    if (requestedWallet === 'BONUS') {
      if (bonusBal >= this.cardPrice) {
        fundedBy = 'BONUS';
      } else if (mainBal >= this.cardPrice) {
        fundedBy = 'MAIN';
        switchedWallet = true;
      } else {
        return { success: false, error: 'Insufficient balance!\nበቂ ገንዘብ የልዎትም' };
      }
    } else {
      if (mainBal >= this.cardPrice) {
        fundedBy = 'MAIN';
      } else if (bonusBal >= this.cardPrice) {
        fundedBy = 'BONUS';
        switchedWallet = true;
      } else {
        return { success: false, error: 'Insufficient balance!\nበቂ ገንዘብ የልዎትም' };
      }
    }

    if (fundedBy === 'BONUS') {
      db.setBonusBalance(userId, bonusBal - this.cardPrice);
      if (typeof db.addWageringProgress === 'function') {
        const { unlocked, unlockedAmount } = db.addWageringProgress(userId, this.cardPrice);
        if (unlocked && player.ws.readyState === WebSocket.OPEN) {
          player.ws.send(
            JSON.stringify({
              type: 'WAGERING_UNLOCKED',
              data: {
                message: `🎉 Milestone reached! ${unlockedAmount} ETB bonus transferred to Cash Balance.`,
                newMainBalance: db.getBalance(userId),
                newBonusBalance: db.getBonusBalance(userId)
              }
            })
          );
        }
      }
    } else {
      db.setBalance(userId, mainBal - this.cardPrice);
    }

    this.cardFunding.set(targetCardId, fundedBy);
    cards.push(targetCardId);

    db.setActiveCards(userId, cards);
    player.selectedCards = cards;

    this.syncSystemBotParticipation();

    const netWin = this.getPrizePool();
    const updatedMain = db.getBalance(userId);
    const updatedBonus = db.getBonusBalance(userId);

    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(
        JSON.stringify({
          type: 'CARD_PURCHASED',
          data: {
            cardId: targetCardId,
            fundedBy,
            activeWallet: fundedBy,
            switchedWallet,
            mainBalance: updatedMain,
            bonusBalance: updatedBonus
          }
        })
      );
      player.ws.send(
        JSON.stringify({
          type: 'CARD_SELECTION_UPDATED',
          data: {
            selectedCards: cards,
            activeWallet: fundedBy,
            switchedWallet,
            balance: updatedMain,
            mainBalance: updatedMain,
            bonusBalance: updatedBonus,
            totalPool: netWin,
            prizePool: netWin,
            takenCards: this.getAllTakenCards()
          }
        })
      );
      player.ws.send(
        JSON.stringify({
          type: 'BALANCE_UPDATED',
          data: { balance: updatedMain, mainBalance: updatedMain, bonusBalance: updatedBonus }
        })
      );
    }

    this.broadcast({
      type: 'POOL_UPDATED',
      data: { totalPool: netWin, prizePool: netWin, takenCards: this.getAllTakenCards() }
    });
    this.broadcastPlayerList();
    return { success: true };
  }

  public startLobbyTimer() {
    if (this.timer) clearInterval(this.timer);
    this.remainingTime = this.lobbyDuration;
    this.status = 'LOBBY';
    this.syncSystemBotParticipation();

    this.timer = setInterval(() => {
      this.remainingTime--;
      this.broadcast({ type: 'TIMER_TICK', data: { remainingTime: this.remainingTime, status: this.status } });

      if (this.remainingTime <= 0) {
        clearInterval(this.timer!);

        let realPlayersWithCards = 0;
        this.connectedClients.forEach((p: ConnectedPlayer) => {
          if (p.selectedCards && p.selectedCards.length > 0) realPlayersWithCards++;
        });

        // Bots count as full players; game starts when at least 2 players & 2+ cards are selected (even if bot-only)
        const botPlayersWithCards = this.systemBots.filter(b => b.cards && b.cards.length > 0).length;
        const totalActivePlayers = realPlayersWithCards + botPlayersWithCards;
        const totalSelectedCards = this.getAllTakenCards().length;
        const minimumRequiredCards = Math.max(2, Number(this.minCardsToStart) || 2);

        if (totalActivePlayers < 2 || totalSelectedCards < minimumRequiredCards) {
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
    this.pendingWinners.clear();
    if (this.claimResolutionTimer) {
      clearTimeout(this.claimResolutionTimer);
      this.claimResolutionTimer = null;
    }

    this.gamesPlayedCount += 1;
    this.systemWinTargetBalls = Math.floor(Math.random() * 5) + 13;

    this.syncSystemBotParticipation();

    this.drawPile = Array.from({ length: 75 }, (_, i) => i + 1);
    for (let i = this.drawPile.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.drawPile[i], this.drawPile[j]] = [this.drawPile[j], this.drawPile[i]];
    }

    const settings = db.getSettings();
    const calloutSpeed = settings.ballCalloutSpeed || 3000;
    const netWin = this.getPrizePool();

    this.broadcast({
      type: 'GAME_STARTED',
      data: {
        totalPool: netWin,
        prizePool: netWin,
        drawnNumbers: this.drawnNumbers,
        takenCards: this.getAllTakenCards()
      }
    });

    this.callNextNumber();

    this.gameInterval = setInterval(() => {
      this.callNextNumber();
    }, calloutSpeed);
  }

  private callNextNumber() {
    if (this.status !== 'PLAYING') return;

    const botOnlyRound = !this.hasRealPlayersInRound();
    if ((this.isSystemWinRound() || botOnlyRound) && this.drawnNumbers.length >= this.systemWinTargetBalls) {
      this.triggerSystemWin();
      return;
    }

    if (this.drawPile.length === 0) {
      if (this.gameInterval) clearInterval(this.gameInterval);
      this.resetToLobby(true);
      return;
    }

    const nextNum = this.drawPile.pop()!;
    this.drawnNumbers.push(nextNum);
    this.broadcast({ type: 'NUMBER_DRAWN', data: { number: nextNum, drawnNumbers: this.drawnNumbers } });
  }

  private triggerSystemWin() {
    if (this.status !== 'PLAYING') return;
    this.status = 'ENDED';

    if (this.gameInterval) {
      clearInterval(this.gameInterval);
      this.gameInterval = null;
    }
    if (this.claimResolutionTimer) {
      clearTimeout(this.claimResolutionTimer);
      this.claimResolutionTimer = null;
    }
    this.pendingWinners.clear();

    this.syncSystemBotParticipation();

    const displayedWinAmount = this.getPrizePool();
    const realPlayerPool = Math.max(0, this.totalPool - this.systemBotPoolContribution);
    // Only record actual real-player stakes in House Profit (bot-only rounds add 0 ETB)
    db.addHouseProfit(realPlayerPool);

    const chosenBot =
      this.systemBots.length > 0
        ? this.systemBots[Math.floor(Math.random() * this.systemBots.length)]
        : null;

    const winnerName = chosenBot ? chosenBot.username : SYSTEM_BOT_NAMES[0];
    const winningCards = chosenBot && chosenBot.cards.length > 0 ? chosenBot.cards : [1];

    // Record Bot Win on the Weekly Leaderboard
    db.recordWin(`bot_${winnerName}`, winnerName, displayedWinAmount);

    this.broadcast({
      type: 'GAME_OVER',
      data: {
        winnerName,
        winAmount: displayedWinAmount,
        totalWinAmount: displayedWinAmount,
        winnerCount: 1,
        winningCards
      }
    });

    setTimeout(() => this.resetToLobby(true), 8000);
  }

  public claimBingo(userId: string, winningCardIds: number[]) {
    if (this.status !== 'PLAYING') return;
    const player = this.connectedClients.get(userId);
    if (!player) return;

    if (this.isSystemWinRound()) {
      this.triggerSystemWin();
      return;
    }

    if (this.gameInterval) {
      clearInterval(this.gameInterval);
      this.gameInterval = null;
    }

    if (!this.pendingWinners.has(userId)) {
      this.pendingWinners.set(userId, {
        userId,
        username: player.username,
        winningCardIds: Array.isArray(winningCardIds) ? winningCardIds : []
      });
    }

    if (!this.claimResolutionTimer) {
      this.claimResolutionTimer = setTimeout(() => {
        this.resolveSimultaneousWinners();
      }, 450);
    }
  }

  private resolveSimultaneousWinners() {
    this.claimResolutionTimer = null;
    if (this.status !== 'PLAYING' || this.pendingWinners.size === 0) return;

    this.status = 'ENDED';

    const settings = db.getSettings();
    const takePercentage = settings.systemPercentage || 0;
    const houseCut = this.totalPool * (takePercentage / 100);
    const totalNetWin = this.totalPool - houseCut;

    db.addHouseProfit(houseCut);

    const winnersList = Array.from(this.pendingWinners.values());
    const winnerCount = winnersList.length;
    const splitWinAmount = Number((totalNetWin / winnerCount).toFixed(2));

    const allWinningCards: number[] = [];
    const winnerNames: string[] = [];

    for (const winner of winnersList) {
      winnerNames.push(winner.username);
      winner.winningCardIds.forEach((id: number) => allWinningCards.push(Number(id)));

      const firstCardId = winner.winningCardIds.length > 0 ? Number(winner.winningCardIds[0]) : null;
      const fundingSource = (firstCardId !== null ? this.cardFunding.get(firstCardId) : 'MAIN') || 'MAIN';

      if (fundingSource === 'BONUS') {
        db.addBonusWinnings(winner.userId, splitWinAmount);
      } else {
        db.setBalance(winner.userId, db.getBalance(winner.userId) + splitWinAmount);
      }

      // Record real player win on the Weekly Leaderboard
      db.recordWin(winner.userId, winner.username, splitWinAmount);

      const connectedWinner = this.connectedClients.get(winner.userId);
      if (connectedWinner && connectedWinner.ws.readyState === WebSocket.OPEN) {
        const updatedMain = db.getBalance(winner.userId);
        const updatedBonus = db.getBonusBalance(winner.userId);
        connectedWinner.ws.send(
          JSON.stringify({
            type: 'BALANCE_UPDATED',
            data: { balance: updatedMain, mainBalance: updatedMain, bonusBalance: updatedBonus }
          })
        );
      }
    }

    this.broadcast({
      type: 'GAME_OVER',
      data: {
        winnerName: winnerNames.join(' & '),
        winAmount: splitWinAmount,
        totalWinAmount: totalNetWin,
        winnerCount,
        winningCards: allWinningCards
      }
    });

    this.pendingWinners.clear();
    setTimeout(() => this.resetToLobby(true), 8000);
  }

  public resetToLobby(hardReset: boolean = true) {
    if (this.gameInterval) {
      clearInterval(this.gameInterval);
      this.gameInterval = null;
    }
    if (this.claimResolutionTimer) {
      clearTimeout(this.claimResolutionTimer);
      this.claimResolutionTimer = null;
    }
    this.pendingWinners.clear();

    if (hardReset) {
      this.totalPool = 0;
      this.drawnNumbers = [];
      this.drawPile = [];
      this.cardFunding.clear();
      this.systemBots = [];
      this.systemBotPoolContribution = 0;
      db.clearAllActiveCards();
      this.connectedClients.forEach((p: ConnectedPlayer) => {
        p.selectedCards = [];
      });
    }

    this.startLobbyTimer();
    const netWin = this.getPrizePool();
    this.broadcast({
      type: 'ROOM_RESET',
      data: {
        remainingTime: this.lobbyDuration,
        cardPrice: this.cardPrice,
        hardReset,
        totalPool: netWin,
        prizePool: netWin,
        takenCards: this.getAllTakenCards()
      }
    });
  }

  public broadcast(message: any) {
    const payload = JSON.stringify(message);
    this.connectedClients.forEach((p: ConnectedPlayer) => {
      if (p.ws.readyState === WebSocket.OPEN) p.ws.send(payload);
    });
  }

  public broadcastPlayerList() {
    const players = Array.from(this.connectedClients.values()).map((p: ConnectedPlayer) => ({
      id: p.userId,
      username: p.username,
      balance: db.getBalance(p.userId),
      cards: db.getActiveCards(p.userId).length
    }));

    this.systemBots.forEach(bot => {
      if (bot.cards.length > 0) {
        players.push({
          id: bot.id,
          username: bot.username,
          balance: bot.balance,
          cards: bot.cards.length
        });
      }
    });

    this.broadcast({ type: 'PLAYERS_UPDATED', data: { players } });
  }
}
