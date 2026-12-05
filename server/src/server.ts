import http from 'http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { BingoRoom } from './engine/BingoRoom';
import { db, initDatabase } from './store';

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use(express.json({ limit: '10mb' }));

const dailyHouseProfitMap: Record<string, number> = {};
const knownUsernames: Map<string, string> = new Map();
const lockedWithdrawalIds: Set<string> = new Set();

if (typeof db.addHouseProfit === 'function') {
  const originalAddHouseProfit = db.addHouseProfit.bind(db);
  db.addHouseProfit = (amount: number) => {
    originalAddHouseProfit(amount);
    const todayKey = new Date().toISOString().slice(0, 10);
    dailyHouseProfitMap[todayKey] = (dailyHouseProfitMap[todayKey] || 0) + Number(amount || 0);
  };
}

export const primaryRoom = new BingoRoom('room_1');

function notifyUserBalanceAndLock(userId: string) {
  const uid = String(userId);
  const p = primaryRoom.connectedClients.get(uid);
  if (p && p.ws.readyState === WebSocket.OPEN) {
    const updatedMain = db.getBalance(uid);
    const updatedBonus = db.getBonusBalance(uid);
    const isLocked = primaryRoom.hasPendingWithdrawal(uid);
    p.ws.send(
      JSON.stringify({
        type: 'BALANCE_UPDATED',
        data: {
          balance: updatedMain,
          mainBalance: updatedMain,
          bonusBalance: updatedBonus,
          accountLocked: isLocked
        }
      })
    );
  }
}

function getAllKnownUsers() {
  const userMap = new Map<
    string,
    {
      id: string;
      userId: string;
      username: string;
      phoneNumber: string;
      balance: number;
      mainBalance: number;
      bonusBalance: number;
      cards: number;
      isOnline: boolean;
    }
  >();

  // 1. Load every registered user from persistent database (depositors + non-depositors)
  const storedUsers = db.getAllUsers();
  for (const u of storedUsers) {
    const uid = String(u.id);
    if (u.username && !u.username.startsWith('User_')) {
      knownUsernames.set(uid, u.username);
    }
    const resolvedName = knownUsernames.get(uid) || u.username || `User_${uid.slice(-4)}`;
    userMap.set(uid, {
      id: uid,
      userId: uid,
      username: resolvedName,
      phoneNumber: u.phoneNumber || db.getPhoneNumber(uid),
      balance: Number(u.balance || 0),
      mainBalance: Number(u.mainBalance || 0),
      bonusBalance: Number(u.bonusBalance || 0),
      cards: (db.getActiveCards(uid) || []).length,
      isOnline: primaryRoom.connectedClients.has(uid)
    });
  }

  // 2. Ensure any currently connected WebSocket players are also included
  primaryRoom.connectedClients.forEach((p: any, uid: string) => {
    if (String(uid).startsWith('Demo_')) return;
    if (p.username) knownUsernames.set(uid, p.username);
    const mainBal = Number(db.getBalance(uid) || 0);
    const bonusBal = Number(db.getBonusBalance(uid) || 0);
    userMap.set(uid, {
      id: uid,
      userId: uid,
      username: p.username || knownUsernames.get(uid) || 'Player',
      phoneNumber: db.getPhoneNumber(uid),
      balance: mainBal,
      mainBalance: mainBal,
      bonusBalance: bonusBal,
      cards: (db.getActiveCards(uid) || []).length,
      isOnline: true
    });
  });

  return Array.from(userMap.values());
}

// --- EXPRESS ROUTES ---
app.get('/api/admin/config', (_req, res) => {
  const s = db.getSettings();
  res.json({
    ...s,
    botCount: primaryRoom.botCount,
    botWinInterval: primaryRoom.botWinInterval,
    systemWinEnabled: primaryRoom.systemWinEnabled,
    gamesPlayedCount: primaryRoom.gamesPlayedCount
  });
});

app.post('/api/admin/config', (req, res) => {
  if (typeof req.body.systemWinEnabled === 'boolean') {
    primaryRoom.setSystemWin(req.body.systemWinEnabled);
  }

  const nextBotCount =
    req.body.botCount !== undefined
      ? Math.min(10, Math.max(0, Math.floor(Number(req.body.botCount))))
      : primaryRoom.botCount;
  const nextBotWinInterval =
    req.body.botWinInterval !== undefined
      ? Math.max(0, Math.floor(Number(req.body.botWinInterval)))
      : primaryRoom.botWinInterval;

  primaryRoom.updateConfig(
    Number(req.body.lobbyDuration),
    Number(req.body.cardPrice),
    Number(req.body.minCardsToStart),
    Number(req.body.systemPercentage),
    Number(req.body.ballCalloutSpeed),
    req.body.systemWinEnabled,
    nextBotCount,
    nextBotWinInterval
  );

  db.saveSettings(
    Number(req.body.lobbyDuration),
    Number(req.body.cardPrice),
    Number(req.body.minCardsToStart),
    Number(req.body.systemPercentage),
    Number(req.body.ballCalloutSpeed),
    req.body.referralBonusAmount !== undefined ? Number(req.body.referralBonusAmount) : undefined,
    req.body.wageringMultiplier !== undefined ? Number(req.body.wageringMultiplier) : undefined,
    {
      minDeposit: req.body.minDeposit !== undefined ? Math.max(1, Number(req.body.minDeposit)) : undefined,
      minWithdrawal: req.body.minWithdrawal !== undefined ? Math.max(1, Number(req.body.minWithdrawal)) : undefined,
      welcomeBonusAmount:
        req.body.welcomeBonusAmount !== undefined ? Math.max(0, Number(req.body.welcomeBonusAmount)) : undefined,
      firstDepositBonusPercent:
        req.body.firstDepositBonusPercent !== undefined
          ? Math.max(0, Number(req.body.firstDepositBonusPercent))
          : undefined,
      happyHourEnabled:
        req.body.happyHourEnabled !== undefined ? Boolean(req.body.happyHourEnabled) : undefined,
      happyHourBonusPercent:
        req.body.happyHourBonusPercent !== undefined
          ? Math.max(0, Number(req.body.happyHourBonusPercent))
          : undefined,
      botCount: nextBotCount,
      botWinInterval: nextBotWinInterval
    }
  );

  res.json({
    success: true,
    ...db.getSettings(),
    botCount: primaryRoom.botCount,
    botWinInterval: primaryRoom.botWinInterval,
    systemWinEnabled: primaryRoom.systemWinEnabled
  });
});

app.post('/api/admin/system-win', (req, res) => {
  const nextState =
    typeof req.body.enabled === 'boolean' ? req.body.enabled : !primaryRoom.systemWinEnabled;

  primaryRoom.setSystemWin(nextState);
  res.json({
    success: true,
    systemWinEnabled: primaryRoom.systemWinEnabled,
    botCount: primaryRoom.botCount,
    botWinInterval: primaryRoom.botWinInterval,
    gamesPlayedCount: primaryRoom.gamesPlayedCount,
    isSystemWinRound: primaryRoom.isSystemWinRound()
  });
});

app.post('/api/admin/bot-settings', (req, res) => {
  const nextBotCount =
    req.body.botCount !== undefined
      ? Math.min(10, Math.max(0, Math.floor(Number(req.body.botCount))))
      : primaryRoom.botCount;
  const nextBotWinInterval =
    req.body.botWinInterval !== undefined
      ? Math.max(0, Math.floor(Number(req.body.botWinInterval)))
      : primaryRoom.botWinInterval;

  primaryRoom.setBotConfig(nextBotCount, nextBotWinInterval);

  const s = db.getSettings();
  db.saveSettings(
    s.lobbyDuration,
    s.cardPrice,
    s.minCardsToStart,
    s.systemPercentage,
    s.ballCalloutSpeed,
    s.referralBonusAmount,
    s.wageringMultiplier,
    {
      botCount: nextBotCount,
      botWinInterval: nextBotWinInterval
    }
  );

  res.json({
    success: true,
    botCount: primaryRoom.botCount,
    activeBotsCount: primaryRoom.systemBots.length,
    botWinInterval: primaryRoom.botWinInterval,
    systemWinEnabled: primaryRoom.systemWinEnabled,
    gamesPlayedCount: primaryRoom.gamesPlayedCount,
    isSystemWinRound: primaryRoom.isSystemWinRound()
  });
});

app.get('/api/admin/stats', (_req, res) => {
  const todayKey = new Date().toISOString().slice(0, 10);
  res.json({
    activePlayers: primaryRoom.connectedClients.size,
    activeBotsCount: primaryRoom.systemBots.length,
    botCount: primaryRoom.botCount,
    botWinInterval: primaryRoom.botWinInterval,
    totalPool: primaryRoom.totalPool,
    prizePool: primaryRoom.getPrizePool(),
    currentRound: primaryRoom.status,
    remainingTime: primaryRoom.remainingTime,
    cardPrice: primaryRoom.cardPrice,
    systemWinEnabled: primaryRoom.systemWinEnabled,
    gamesPlayedCount: primaryRoom.gamesPlayedCount,
    isSystemWinRound: primaryRoom.isSystemWinRound(),
    dailyHouseProfitMap,
    houseProfitToday: dailyHouseProfitMap[todayKey] || 0,
    ...db.getStats()
  });
});

app.get('/api/admin/players', (_req, res) => {
  res.json({
    players: Array.from(primaryRoom.connectedClients.values()).map((p: any) => ({
      id: p.userId,
      username: p.username,
      phoneNumber: db.getPhoneNumber(p.userId),
      balance: db.getBalance(p.userId),
      bonusBalance: db.getBonusBalance(p.userId),
      cards: db.getActiveCards(p.userId).length
    }))
  });
});

app.get('/api/admin/users', (_req, res) => {
  res.json({ users: getAllKnownUsers() });
});

app.post('/api/admin/users/balance', (req, res) => {
  const userId = String(req.body.userId || '').trim();
  if (!userId) return res.status(400).json({ error: 'User ID is required' });

  db.registerUser(userId, req.body.username ? String(req.body.username) : undefined);
  if (req.body.username) knownUsernames.set(userId, String(req.body.username));
  if (req.body.mainBalance !== undefined) db.setBalance(userId, Math.max(0, Number(req.body.mainBalance)));
  if (req.body.bonusBalance !== undefined) db.setBonusBalance(userId, Math.max(0, Number(req.body.bonusBalance)));

  notifyUserBalanceAndLock(userId);
  res.json({
    success: true,
    userId,
    balance: db.getBalance(userId),
    bonusBalance: db.getBonusBalance(userId)
  });
});

app.post('/api/admin/users/bonus-all', (req, res) => {
  const amount = Math.max(0, Number(req.body.amount) || 0);
  if (!amount || amount <= 0) {
    return res.status(400).json({ error: 'Bonus amount must be greater than 0 ETB.' });
  }

  const updatedIds = db.creditAllUsersBonus(amount);
  for (const uid of updatedIds) {
    notifyUserBalanceAndLock(uid);
  }

  res.json({ success: true, count: updatedIds.length, amount });
});

app.delete('/api/admin/users/:userId', (req, res) => {
  const userId = String(req.params.userId || '').trim();
  if (!userId) return res.status(400).json({ error: 'User ID is required' });

  knownUsernames.delete(userId);
  const connected = primaryRoom.connectedClients.get(userId);
  if (connected) {
    try {
      connected.ws.close();
    } catch (e) {}
    primaryRoom.removePlayer(userId);
  }

  db.deleteUser(userId);
  primaryRoom.broadcastPlayerList();
  res.json({ success: true, userId });
});

app.get('/api/leaderboard', (_req, res) => {
  res.json({
    leaderboard: db.getLeaderboard(20),
    ...db.getLeaderboardResetInfo()
  });
});

app.post('/api/admin/leaderboard/reset', (_req, res) => {
  db.resetLeaderboard();
  res.json({ success: true, ...db.getLeaderboardResetInfo() });
});

app.get('/api/payment-methods', (_req, res) => {
  const s = db.getSettings();
  const minDeposit = Number(s.minDeposit ?? 50);
  const minWithdrawal = Number(s.minWithdrawal ?? 100);
  const accounts = (db.getPaymentAccounts() || []).map((a: any) => ({
    ...a,
    minDeposit,
    minWithdrawal
  }));
  res.json({
    accounts,
    minDeposit,
    minWithdrawal,
    happyHourEnabled: Boolean(s.happyHourEnabled),
    happyHourBonusPercent: Number(s.happyHourBonusPercent || 0),
    firstDepositBonusPercent: Number(s.firstDepositBonusPercent || 0)
  });
});

app.post('/api/admin/payment-methods', (req, res) => {
  const a = db.getPaymentAccounts();
  a.push({
    id: Date.now().toString(),
    type: req.body.type || 'DEPOSIT',
    provider: req.body.provider,
    accountNumber: req.body.accountNumber,
    accountName: req.body.accountName,
    instructions: req.body.instructions,
    isActive: true
  });
  db.savePaymentAccounts(a);
  res.json({ success: true });
});

app.put('/api/admin/payment-methods/:id', (req, res) => {
  const a = db.getPaymentAccounts();
  const i = a.findIndex((x: any) => String(x.id) === String(req.params.id));
  if (i > -1) {
    a[i] = { ...a[i], ...req.body };
    db.savePaymentAccounts(a);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Not found' });
  }
});

app.delete('/api/admin/payment-methods/:id', (req, res) => {
  db.savePaymentAccounts(db.getPaymentAccounts().filter((a: any) => String(a.id) !== String(req.params.id)));
  res.json({ success: true });
});

app.get('/api/admin/transactions/pending', (_req, res) => {
  res.json({ transactions: db.getTransactions().filter((t: any) => t.status === 'PENDING') });
});

app.get('/api/admin/transactions/history', (_req, res) => {
  res.json({ transactions: db.getTransactions().filter((t: any) => t.status === 'APPROVED') });
});

app.post('/api/wallet/deposit', (req, res) => {
  const uid = String(req.body.userId);
  const amount = Number(req.body.amount);
  const transactionRef = String(req.body.transactionRef || '').trim();
  const screenshot = req.body.screenshot || null;
  const minDeposit = Number(db.getSettings().minDeposit ?? 50);

  if (!amount || amount < minDeposit) {
    return res.status(400).json({ error: `Minimum deposit amount is ${minDeposit} ETB.` });
  }

  if (!transactionRef && !screenshot) {
    return res.status(400).json({
      error: 'Strict Verification Required: You must provide either a Transaction ID or upload a Payment Screenshot.'
    });
  }

  if (req.body.username) knownUsernames.set(uid, req.body.username);
  db.registerUser(uid, req.body.username);

  db.addTransaction({
    id: Date.now().toString(),
    userId: uid,
    username: req.body.username || 'Player',
    type: 'DEPOSIT',
    amount,
    paymentMethod: req.body.paymentMethod,
    transactionRef,
    screenshot,
    status: 'PENDING',
    createdAt: new Date().toISOString()
  });

  res.json({ success: true });
});

app.post('/api/wallet/withdraw', (req, res) => {
  const uid = String(req.body.userId);
  const amount = Number(req.body.amount);

  if (primaryRoom.hasPendingWithdrawal(uid)) {
    return res.status(400).json({
      error: 'You already have a pending withdrawal request. Your account is locked until admin review.'
    });
  }

  const activeCards = db.getActiveCards(uid) || [];
  if (activeCards.length > 0) {
    return res.status(400).json({
      error: 'Cannot request a withdrawal while you have active cards in a round.'
    });
  }

  const minWithdrawal = Number(db.getSettings().minWithdrawal ?? 100);
  if (!amount || amount < minWithdrawal) {
    return res.status(400).json({ error: `Minimum withdrawal amount is ${minWithdrawal} ETB.` });
  }

  const currentBalance = Number(db.getBalance(uid) || 0);
  if (currentBalance < amount) {
    return res.status(400).json({ error: 'Insufficient cash balance for this withdrawal.' });
  }

  if (req.body.username) knownUsernames.set(uid, req.body.username);
  db.registerUser(uid, req.body.username);

  const newBalance = Math.max(0, Number((currentBalance - amount).toFixed(2)));
  db.setBalance(uid, newBalance);

  const txId = Date.now().toString();
  lockedWithdrawalIds.add(txId);

  db.addTransaction({
    id: txId,
    userId: uid,
    username: req.body.username || 'Player',
    type: 'WITHDRAW',
    amount,
    paymentMethod: req.body.paymentMethod,
    accountDetails: req.body.accountDetails || '',
    status: 'PENDING',
    balanceLocked: true,
    createdAt: new Date().toISOString()
  });

  notifyUserBalanceAndLock(uid);
  primaryRoom.broadcastPlayerList();

  res.json({ success: true, balance: newBalance, accountLocked: true });
});

app.post('/api/admin/transactions/:id/:action', async (req, res) => {
  const txId = String(req.params.id);
  const action = String(req.params.action);

  const existingTx = (db.getTransactions() || []).find((t: any) => String(t.id) === txId) as any;
  if (!existingTx) return res.status(404).json({ error: 'Transaction not found' });

  const uid = String(existingTx.userId);
  const wasBalanceLocked = Boolean(existingTx.balanceLocked || lockedWithdrawalIds.has(txId));

  // REJECT: Refund locked withdrawal if needed, then permanently delete record
  if (action !== 'approve') {
    if (existingTx.type === 'WITHDRAW' && wasBalanceLocked) {
      const cur = Number(db.getBalance(uid) || 0);
      db.setBalance(uid, Number((cur + Number(existingTx.amount || 0)).toFixed(2)));
    }
    lockedWithdrawalIds.delete(txId);
    db.deleteTransaction(txId);
    notifyUserBalanceAndLock(uid);
    primaryRoom.broadcastPlayerList();
    return res.json({ success: true, discarded: true });
  }

  // APPROVE
  const tx = db.updateTransactionStatus(txId, 'APPROVED');
  lockedWithdrawalIds.delete(txId);

  if (tx) {
    const cur = Number(db.getBalance(uid) || 0);
    if (tx.type === 'DEPOSIT') {
      const depositAmount = Number(tx.amount || 0);
      db.setBalance(uid, Number((cur + depositAmount).toFixed(2)));

      const s = db.getSettings();
      let totalBonusPercent = Number(s.firstDepositBonusPercent || 0);

      if (s.happyHourEnabled && Number(s.happyHourBonusPercent || 0) > 0) {
        totalBonusPercent += Number(s.happyHourBonusPercent || 0);
      }

      if (totalBonusPercent > 0) {
        const bonusAward = Number(((depositAmount * totalBonusPercent) / 100).toFixed(2));
        db.addBonusBalance(uid, bonusAward);
      }
    } else if (tx.type === 'WITHDRAW' && !wasBalanceLocked) {
      db.setBalance(uid, Math.max(0, Number((cur - Number(tx.amount || 0)).toFixed(2))));
    }
    notifyUserBalanceAndLock(uid);
    primaryRoom.broadcastPlayerList();
  }

  res.json({ success: true });
});

app.post('/api/admin/room/reset', (_req, res) => {
  primaryRoom.resetToLobby(true);
  res.json({ success: true });
});

app.get('/api/user/profile/:userId', (req, res) => {
  const profile = db.getUserProfile(req.params.userId);
  res.json({
    ...profile,
    accountLocked: primaryRoom.hasPendingWithdrawal(req.params.userId)
  });
});

// --- WEBSOCKET ENGINE ---
const wss = new WebSocketServer({ server });
wss.on('connection', (ws: WebSocket) => {
  let authUserId: string | null = null;
  (ws as any).isAlive = true;
  ws.on('pong', () => {
    (ws as any).isAlive = true;
  });

  ws.on('message', (msg: string) => {
    try {
      const { type, data } = JSON.parse(msg.toString());
      if (type === 'PING') return ws.send(JSON.stringify({ type: 'PONG' }));

      if (type === 'AUTH') {
        authUserId = String(data?.userId || data?.id);
        const uname = data?.username || data?.first_name || 'Player';
        knownUsernames.set(authUserId, uname);
        db.registerUser(authUserId, uname);

        const welcome = db.claimWelcomeBonus(authUserId);
        primaryRoom.handlePlayerJoin(authUserId, uname, ws);

        if (welcome.claimed && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'WELCOME_BONUS_AWARDED',
              data: {
                amount: welcome.amount,
                bonusBalance: db.getBonusBalance(authUserId),
                message: `🎁 Welcome Bonus! +${welcome.amount} ETB credited to your Bonus Wallet.`
              }
            })
          );
        }
      }

      if (type === 'SELECT_CARD' && authUserId) {
        const walletType = data?.walletType === 'BONUS' ? 'BONUS' : 'MAIN';
        const r = primaryRoom.handleSelectCard(authUserId, Number(data?.cardId), walletType);
        if (!r.success && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ERROR', data: { message: r.error } }));
        }
      }

      if (type === 'CLAIM_BINGO' && authUserId) {
        primaryRoom.claimBingo(authUserId, data?.cardIds || []);
      }
    } catch (err) {}
  });

  ws.on('close', () => {
    if (authUserId) {
      const p = primaryRoom.connectedClients.get(authUserId);
      if (p && p.ws === ws) primaryRoom.removePlayer(authUserId);
    }
  });
});

setInterval(() => {
  wss.clients.forEach((ws: WebSocket) => {
    if ((ws as any).isAlive === false) return ws.terminate();
    (ws as any).isAlive = false;
    ws.ping();
  });
}, 15000);

// --- TELEGRAM BOT ENGINE ---
const botToken = process.env.BOT_TOKEN;
const WEB_APP_URL = process.env.WEB_APP_URL || 'https://gojobingo.vercel.app';

if (botToken) {
  // @ts-ignore
  const TelegramBot = require('node-telegram-bot-api');
  const bot = new TelegramBot(botToken, { polling: true });

  const DIVIDER = '\n────────────────────\n';

  const persistentMenuKeyboard = {
    keyboard: [
      [{ text: '🎮 Play (መጫወት)' }],
      [{ text: '💳 Deposit (ገቢ)' }, { text: '🏦 Withdraw (ወጪ)' }],
      [{ text: '📖 Instructions (አጠቃቀም)' }, { text: '📞 Support (እርዳታ)' }]
    ],
    resize_keyboard: true,
    is_persistent: true
  };

  const shareContactKeyboard = {
    keyboard: [[{ text: '📱 Share Contact (ስልክ ቁጥር ያጋሩ)', request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true
  };

  const sendMainWelcome = async (chatId: number, bonusEn: string = '', bonusAm: string = '') => {
    await bot.sendMessage(
      chatId,
      `👋 *Welcome to Musika Bingo!*\n\n` +
        `Use the menu buttons below for quick access to *Play*, *Deposit*, *Withdraw*, *Instructions*, or *Support*.${bonusEn}` +
        DIVIDER +
        `👋 *እንኳን ወደ ሙዚቃ ቢንጎ በደህና መጡ!*\n\n` +
        `ከታች ያሉትን የ Menu ቁልፎች በመጠቀም ፈጣን አገልግሎቶችን (መጫወት፣ ገቢ፣ ወጪ፣ አጠቃቀም እና እርዳታ) ማግኘት ይችላሉ።${bonusAm}`,
      {
        parse_mode: 'Markdown',
        reply_markup: persistentMenuKeyboard
      }
    );

    await bot.sendMessage(
      chatId,
      `🎮 Tap *PLAY NOW* below to enter the live Bingo room and win real cash prizes!` +
        DIVIDER +
        `🎮 ከታች ያለውን *PLAY NOW (አሁን ለመጫወት)* ቁልፍ በመንካት ወደ ቀጥታ የቢንጎ ጨዋታ በመግባት ትክክለኛ ገንዘብ (ሽልማቶችን) ያሸንፉ!`,
      {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[{ text: '🎮 PLAY NOW (አሁን ለመጫወት)', web_app: { url: WEB_APP_URL } }]]
        }
      }
    );
  };

  bot.onText(/\/start(?:\s+(.+))?/, async (msg: any, match: any) => {
    const chatId = msg.chat.id;
    const userId = String(msg.from.id);
    const username = msg.from.username ? `@${msg.from.username}` : msg.from.first_name || 'Player';
    knownUsernames.set(userId, username);
    db.registerUser(userId, username);

    if (msg.chat.type === 'private') {
      db.saveChatId(chatId);
    }

    const startPayload = match && match[1] ? match[1].trim() : '';
    if (startPayload.startsWith('ref_')) {
      const referrerId = startPayload.replace('ref_', '');
      if (referrerId && referrerId !== userId) {
        const registered = db.registerReferral(userId, referrerId);
        if (registered) {
          const reward = db.getSettings().referralBonusAmount || 20;
          try {
            await bot.sendMessage(
              Number(referrerId),
              `🎉 *Referral Reward!*\n\n` +
                `${username} joined using your invite link.\n` +
                `💰 *+${reward} ETB* bonus cash has been credited to your Bonus Wallet! Play cards to unlock it to withdrawable cash.` +
                DIVIDER +
                `🎉 *የጓደኛ ግብዣ ሽልማት!*\n\n` +
                `${username} በእርስዎ የግብዣ ሊንክ ተመዝግቧል።\n` +
                `💰 *+${reward} ብር* የቦነስ ሂሳብ ወደ ቦነስ ዋሌትዎ ገብቷል! ካርዶችን በመጫወት ወደ ዋናው (ወጪ የሚሆን) ሂሳብዎ ይቀይሩት።`,
              { parse_mode: 'Markdown' }
            );
          } catch (err) {}
        }
      }
    }

    if (!db.hasPhoneNumber(userId)) {
      return bot.sendMessage(
        chatId,
        `📱 *Quick Verification Required*\n\n` +
          `Please tap the *Share Contact* button below to verify your phone number and unlock Musika Bingo.` +
          DIVIDER +
          `📱 *ፈጣን የስልክ ቁጥር ማረጋገጫ*\n\n` +
          `አካውንትዎን ለማረጋገጥ እና ሙዚቃ ቢንጎን ለመጀመር እባክዎን ከታች ያለውን *Share Contact (ስልክ ቁጥር ያጋሩ)* ቁልፍ ይንኩ።`,
        {
          parse_mode: 'Markdown',
          reply_markup: shareContactKeyboard
        }
      );
    }

    const welcome = db.claimWelcomeBonus(userId);
    const bonusEn = welcome.claimed
      ? `\n\n🎁 *New User Bonus:* +${welcome.amount} ETB has been added to your Bonus Wallet!`
      : '';
    const bonusAm = welcome.claimed
      ? `\n\n🎁 *የአዲስ ተመዝጋቢ ቦነስ:* +${welcome.amount} ብር ወደ ቦነስ ዋሌትዎ ገብቷል!`
      : '';

    await sendMainWelcome(chatId, bonusEn, bonusAm);
  });

  bot.on('contact', async (msg: any) => {
    const chatId = msg.chat.id;
    const userId = String(msg.from.id);
    const username = msg.from.username ? `@${msg.from.username}` : msg.from.first_name || 'Player';
    const contact = msg.contact;

    if (!contact || String(contact.user_id) !== userId) {
      return bot.sendMessage(
        chatId,
        `❌ Please use the *Share Contact* button below to share your own phone number.` +
          DIVIDER +
          `❌ እባክዎን የራስዎን ስልክ ቁጥር ለማጋራት ከታች ያለውን *Share Contact (ስልክ ቁጥር ያጋሩ)* ቁልፍ ይንኩ።`,
        { parse_mode: 'Markdown', reply_markup: shareContactKeyboard }
      );
    }

    knownUsernames.set(userId, username);
    db.registerUser(userId, username, contact.phone_number);
    db.setPhoneNumber(userId, contact.phone_number);

    const welcome = db.claimWelcomeBonus(userId);
    const bonusEn = welcome.claimed
      ? `\n\n🎁 *New User Bonus:* +${welcome.amount} ETB has been added to your Bonus Wallet!`
      : '';
    const bonusAm = welcome.claimed
      ? `\n\n🎁 *የአዲስ ተመዝጋቢ ቦነስ:* +${welcome.amount} ብር ወደ ቦነስ ዋሌትዎ ገብቷል!`
      : '';

    await bot.sendMessage(
      chatId,
      `✅ *Phone Number Verified!* (${contact.phone_number})` +
        DIVIDER +
        `✅ *ስልክ ቁጥርዎ በተሳካ ሁኔታ ተረጋግጧል!* (${contact.phone_number})`,
      { parse_mode: 'Markdown' }
    );

    await sendMainWelcome(chatId, bonusEn, bonusAm);
  });

  bot.onText(/\/help/, (msg: any) => {
    bot.sendMessage(
      msg.chat.id,
      `📞 *Customer Support:* @kirubel2005\n\n` +
        `If you have any questions or issues with deposits, withdrawals, or gameplay, please contact our support team.` +
        DIVIDER +
        `📞 *የደንበኞች አገልግሎት:* @kirubel2005\n\n` +
        `ስለ ገቢ፣ ወጪ ወይም ጨዋታው ማንኛውም ጥያቄ ወይም አስተያየት ካለዎት በ @kirubel2005 ቴሌግራም አካውንት ማናገር ይችላሉ።`,
      { parse_mode: 'Markdown' }
    );
  });

  bot.on('message', async (msg: any) => {
    if (msg.contact) return;
    const content = (msg.text || msg.caption || '').trim();
    const chatId = msg.chat.id;
    const userId = String(msg.from?.id || '');
    const username = msg.from?.username ? `@${msg.from.username}` : msg.from?.first_name || 'Player';

    if (userId) {
      knownUsernames.set(userId, username);
      db.registerUser(userId, username);
    }

    if (content.startsWith('/askcontact')) {
      const parts = content.split(' ');
      const password = parts[1];
      if (password !== 'musikaadmin' && password !== 'gojjoadmin') {
        return bot.sendMessage(chatId, '❌ Unauthorized. Format: /askcontact musikaadmin');
      }

      const allUsers = db.getAllChatIds();
      let sentCount = 0;
      bot.sendMessage(chatId, `📱 Sending contact verification request to unverified users...`);

      for (const targetChatId of allUsers) {
        if (db.hasPhoneNumber(targetChatId)) continue;
        try {
          await bot.sendMessage(
            targetChatId,
            `📱 *Account Security Update – Musika Bingo*\n\n` +
              `Please tap the *Share Contact* button below to verify your phone number for faster deposits, withdrawals, and account security.` +
              DIVIDER +
              `📱 *የአካውንት ደህንነት ማሻሻያ – ሙዚቃ ቢንጎ*\n\n` +
              `ፈጣን ገቢ እና ወጪ ለማግኘት እንዲሁም አካውንትዎን ለመጠበቅ እባክዎን ከታች ያለውን *Share Contact (ስልክ ቁጥር ያጋሩ)* ቁልፍ በመንካት ስልክ ቁጥርዎን ያረጋግጡ።`,
            { parse_mode: 'Markdown', reply_markup: shareContactKeyboard }
          );
          sentCount++;
        } catch (err) {}
      }
      return bot.sendMessage(chatId, `✅ Contact request sent to ${sentCount} existing unverified user(s).`);
    }

    if (content.startsWith('/start') || content.startsWith('/help')) return;

    if (!content.startsWith('/post') && !db.hasPhoneNumber(userId)) {
      return bot.sendMessage(
        chatId,
        `📱 Please share your phone number first using the button below to continue.` +
          DIVIDER +
          `📱 እባክዎን ለመቀጠል ከታች ያለውን *Share Contact (ስልክ ቁጥር ያጋሩ)* ቁልፍ በመንካት ስልክ ቁጥርዎን ያጋሩ።`,
        { parse_mode: 'Markdown', reply_markup: shareContactKeyboard }
      );
    }

    if (content.startsWith('🎮 Play')) {
      return bot.sendMessage(
        chatId,
        `🎮 *Musika Bingo Live Room*\n\n` +
          `Tap the button below to pick your cards and win real cash prizes!` +
          DIVIDER +
          `🎮 *የሙዚቃ ቢንጎ ቀጥታ መጫወቻ*\n\n` +
          `ካርድዎን ለመምረጥ እና ትክክለኛ ገንዘብ (ሽልማቶችን) ለማሸነፍ ከታች ያለውን ቁልፍ ይንኩ 👇`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '🚀 Launch Musika Bingo (አሁን ይጫወቱ)', web_app: { url: WEB_APP_URL } }]]
          }
        }
      );
    }

    if (content.startsWith('💳 Deposit')) {
      const s = db.getSettings();
      const minDep = Number(s.minDeposit ?? 50);
      const depositAccounts = (db.getPaymentAccounts() || []).filter((a: any) => a.type === 'DEPOSIT');
      const accountsTextEn =
        depositAccounts.length > 0
          ? depositAccounts.map((a: any) => `• *${a.provider}*: \`${a.accountNumber}\` (${a.accountName})`).join('\n')
          : '• Open the Web App Cashier to view active deposit accounts.';
      const accountsTextAm =
        depositAccounts.length > 0
          ? depositAccounts.map((a: any) => `• *${a.provider}*: \`${a.accountNumber}\` (${a.accountName})`).join('\n')
          : '• ንቁ የሆኑ የክፍያ አካውንቶችን ለማየት አፑን ይክፈቱ።';

      return bot.sendMessage(
        chatId,
        `💳 *Deposit Instructions*\n\n` +
          `• *Minimum Deposit:* ${minDep} ETB\n\n` +
          `*Available Accounts:*\n${accountsTextEn}\n\n` +
          `1. Transfer your deposit amount to one of the accounts above.\n` +
          `2. Open the game, tap your *Wallet / Cashier* (or *+*), and enter the amount.\n` +
          `3. Select your payment method and enter your *Transaction ID* or upload a *Payment Screenshot*.\n` +
          `4. Tap *Submit* for fast approval.` +
          DIVIDER +
          `💳 *ገንዘብ ገቢ አደራረግ መመሪያ*\n\n` +
          `• *ትንሹ ገቢ ማድረግ የሚቻለው:* ${minDep} ብር ነው\n\n` +
          `*ገቢ የሚደረግባቸው አካውንቶች:*\n${accountsTextAm}\n\n` +
          `1፥ ከላይ ካሉት አካውንቶች አንዱን መርጠው ማስገባት የሚፈልጉትን የገንዘብ መጠን ያስተላልፉ።\n` +
          `2፥ 🎮 *PLAY NOW* በመንካት ወደ ጨዋታው ይግቡና *"+"* ምልክት ወይም *Wallet / Deposit* የሚለውን ይንኩ።\n` +
          `3፥ ያስገቡትን የገንዘብ መጠን ይሙሉ እና የክፍያ አማራጭ (Telebirr / CBE) ይምረጡ።\n` +
          `4፥ የደረሰኝ ቁጥር (Transaction ID) ያስገቡ ወይም የከፈሉበትን *Screenshot* ይላኩና *Submit* የሚለውን ይንኩ።`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '💳 Open Cashier in App (ገቢ ለማድረግ)', web_app: { url: WEB_APP_URL } }]]
          }
        }
      );
    }

    if (content.startsWith('🏦 Withdraw')) {
      const s = db.getSettings();
      const minWith = Number(s.minWithdrawal ?? 100);
      const currentBal = Number(db.getBalance(userId) || 0).toFixed(2);

      return bot.sendMessage(
        chatId,
        `🏦 *Withdraw Winnings*\n\n` +
          `• *Your Cash Balance:* ${currentBal} ETB\n` +
          `• *Minimum Withdrawal:* ${minWith} ETB\n\n` +
          `1. Tap the button below to open Musika Bingo.\n` +
          `2. Open the *Wallet / Cashier* and switch to the *Withdraw* tab.\n` +
          `3. Select your payment method, enter your Account Name and Phone/Account Number, and tap *Withdraw*.` +
          DIVIDER +
          `🏦 *ገንዘብ ወጪ አደራረግ መመሪያ*\n\n` +
          `• *ያለዎት ቀሪ ሂሳብ (Cash):* ${currentBal} ብር\n` +
          `• *ትንሹ ወጪ ማድረግ የሚቻለው:* ${minWith} ብር ነው\n\n` +
          `1፥ ከታች ያለውን ቁልፍ በመንካት ወደ ሙዚቃ ቢንጎ ይግቡ።\n` +
          `2፥ *Wallet* የሚለውን በመንካት ወደ *Withdraw (ወጪ)* ገጽ ይሂዱ።\n` +
          `3፥ የክፍያ አማራጭ ይምረጡ (Telebirr / CBE)፣ የአካውንት ስም እና ስልክ/አካውንት ቁጥር ያስገቡ።\n` +
          `4፥ *Withdraw* የሚለውን ሲነኩ አድሚን አረጋግጦ ወዲያውኑ ይልክልዎታል።`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '🏦 Open Withdrawal Cashier (ወጪ ለማድረግ)', web_app: { url: WEB_APP_URL } }]]
          }
        }
      );
    }

    if (content.startsWith('📖 Instructions')) {
      const s = db.getSettings();
      const minDep = Number(s.minDeposit ?? 50);
      const minWith = Number(s.minWithdrawal ?? 100);
      const cardStake = Number(s.cardPrice || primaryRoom.cardPrice || 10);

      return bot.sendMessage(
        chatId,
        `📖 *Musika Bingo – Complete Game Guide*\n\n` +
          `1️⃣ *Select Cards:* During the lobby countdown, choose between 1 and 4 Bingo cards (${cardStake} ETB per card) using your Cash or Bonus wallet.\n` +
          `2️⃣ *Match Numbers:* When the countdown ends, numbers (1–75) are called automatically on the live board.\n` +
          `3️⃣ *Claim Bingo:* Complete a horizontal, vertical, diagonal, or 4-corners line first and tap *BINGO* to win the Net Prize Pool!\n` +
          `4️⃣ *Deposits & Withdrawals:* Minimum deposit is *${minDep} ETB* (requires Transaction ID or receipt screenshot). Minimum withdrawal is *${minWith} ETB*.\n` +
          `5️⃣ *Invite & Earn:* Share your invite link from the *Profile* page to earn bonus cash whenever friends join!` +
          DIVIDER +
          `📖 *የሙዚቃ ቢንጎ – ሙሉ የአጠቃቀም መመሪያ*\n\n` +
          `1️⃣ *ካርድ መምረጥ:* የመቆያ ሰዓቱ (Lobby) ከማለቁ በፊት በዋናው (Cash) ወይም በቦነስ (Bonus) ሂሳብዎ ከ1 እስከ 4 የቢንጎ ካርዶችን ይምረጡ (የአንድ ካርድ ዋጋ ${cardStake} ብር ነው)።\n` +
          `2️⃣ *ቁጥሮችን መከታተል:* የመቆያ ሰዓቱ ሲያልቅ ከ1 እስከ 75 ያሉ ቁጥሮች በራስ-ሰር እየተጠሩ በቦርዱ ላይ ይበራሉ።\n` +
          `3️⃣ *ቢንጎ ማለት (ማሸነፍ):* ወደ ጎን፣ ወደ ታች፣ ሰያፍ (Diagonal) ወይም አራቱን ማዕዘናት ቀድመው ሲጨርሱ *BINGO* የሚለውን ቁልፍ በመንካት ሽልማቶችን ያሸንፉ!\n` +
          `4️⃣ *ገቢ እና ወጪ:* ትንሹ ገቢ *${minDep} ብር* (የደረሰኝ ቁጥር ወይም Screenshot ያስፈልጋል)፣ ትንሹ ወጪ *${minWith} ብር* ነው።\n` +
          `5️⃣ *ጓደኛ ይጋብዙ:* ከ *Profile* ገጽዎ የግብዣ ሊንክዎን ለጓደኞችዎ በማጋራት ተጨማሪ የቦነስ ገንዘብ ያግኙ!`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '🎮 Play Musika Bingo Now (አሁን ይጫወቱ)', web_app: { url: WEB_APP_URL } }]]
          }
        }
      );
    }

    if (content.startsWith('📞 Support')) {
      return bot.sendMessage(
        chatId,
        `📞 *Customer Support*\n\n` +
          `For fast help with deposits, withdrawals, or any game questions, contact our support team: @kirubel2005` +
          DIVIDER +
          `📞 *የደንበኞች አገልግሎት (እርዳታ)*\n\n` +
          `ስለ ገቢ፣ ወጪ ወይም ጨዋታው ማንኛውም ጥያቄ ወይም እገዛ ካስፈለገዎት የደንበኞች አገልግሎታችንን በ @kirubel2005 ያናግሩ።`,
        { parse_mode: 'Markdown' }
      );
    }

    if (content.startsWith('/post')) {
      const parts = content.split(' ');
      const password = parts[1];
      const actualMessage = parts.slice(2).join(' ');

      if (password !== 'musikaadmin' && password !== 'gojjoadmin') {
        return bot.sendMessage(chatId, '❌ Unauthorized. Format: /post musikaadmin [message or image caption]');
      }

      const allUsers = db.getAllChatIds();
      let sentCount = 0;
      bot.sendMessage(chatId, `🚀 Broadcasting to ${allUsers.length} users...`);

      for (const targetChatId of allUsers) {
        try {
          if (msg.photo) {
            const photoId = msg.photo[msg.photo.length - 1].file_id;
            await bot.sendPhoto(targetChatId, photoId, { caption: actualMessage, parse_mode: 'Markdown' });
          } else if (msg.video) {
            const videoId = msg.video.file_id;
            await bot.sendVideo(targetChatId, videoId, { caption: actualMessage, parse_mode: 'Markdown' });
          } else {
            await bot.sendMessage(targetChatId, `📢 *Update:*\n\n${actualMessage}`, { parse_mode: 'Markdown' });
          }
          sentCount++;
        } catch (err) {}
      }
      bot.sendMessage(chatId, `✅ Broadcast complete! Delivered to ${sentCount} users.`);
    }
  });
}

const PORT = Number(process.env.PORT) || 4000;
initDatabase().then(() => {
  server.listen(PORT, '0.0.0.0', () => console.log('Server running on port ' + PORT));
});
