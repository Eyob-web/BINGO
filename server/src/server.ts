import http from 'http';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { WebSocketServer, WebSocket } from 'ws';
import { BingoRoom } from './engine/BingoRoom';
import { db, initDatabase } from './store';

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use(express.json({ limit: '10mb' }));

// Track daily house profit and custom deposit/withdrawal limits
const dailyHouseProfitMap: Record<string, number> = {};
const knownUsernames: Map<string, string> = new Map();
// Tracks withdrawals whose balance was already locked/deducted upon request
const lockedWithdrawalIds: Set<string> = new Set();

const customLimits = {
  minDeposit: Number((db.getSettings() as any)?.minDeposit || 50),
  minWithdrawal: Number((db.getSettings() as any)?.minWithdrawal || 100)
};

if (typeof db.addHouseProfit === 'function') {
  const originalAddHouseProfit = db.addHouseProfit.bind(db);
  db.addHouseProfit = (amount: number) => {
    originalAddHouseProfit(amount);
    const todayKey = new Date().toISOString().slice(0, 10);
    dailyHouseProfitMap[todayKey] = (dailyHouseProfitMap[todayKey] || 0) + Number(amount || 0);
  };
}

export const primaryRoom = new BingoRoom('room_1');

// Helper to push live balance and lock state to a connected player
function notifyUserBalanceAndLock(userId: string) {
  const uid = String(userId);
  const p = primaryRoom.connectedClients.get(uid);
  if (p && p.ws.readyState === WebSocket.OPEN) {
    const updatedMain = db.getBalance(uid);
    const updatedBonus = typeof db.getBonusBalance === 'function' ? db.getBonusBalance(uid) : 0;
    const isLocked = primaryRoom.hasPendingWithdrawal(uid);
    p.ws.send(JSON.stringify({
      type: 'BALANCE_UPDATED',
      data: {
        balance: updatedMain,
        mainBalance: updatedMain,
        bonusBalance: updatedBonus,
        accountLocked: isLocked
      }
    }));
  }
}

// Helper to gather all known and online users safely
function getAllKnownUsers() {
  const userMap = new Map<string, {
    id: string;
    username: string;
    balance: number;
    bonusBalance: number;
    cards: number;
    isOnline: boolean;
  }>();

  const rawDb = db as any;
  if (rawDb.users && typeof rawDb.users.forEach === 'function') {
    rawDb.users.forEach((val: any, key: string) => {
      const uid = String(key);
      userMap.set(uid, {
        id: uid,
        username: val?.username || knownUsernames.get(uid) || `User_${uid.slice(-4)}`,
        balance: Number(db.getBalance(uid) || 0),
        bonusBalance: typeof db.getBonusBalance === 'function' ? Number(db.getBonusBalance(uid) || 0) : 0,
        cards: (db.getActiveCards(uid) || []).length,
        isOnline: primaryRoom.connectedClients.has(uid)
      });
    });
  } else if (rawDb.balances && typeof rawDb.balances.forEach === 'function') {
    rawDb.balances.forEach((_bal: number, key: string) => {
      const uid = String(key);
      userMap.set(uid, {
        id: uid,
        username: knownUsernames.get(uid) || `User_${uid.slice(-4)}`,
        balance: Number(db.getBalance(uid) || 0),
        bonusBalance: typeof db.getBonusBalance === 'function' ? Number(db.getBonusBalance(uid) || 0) : 0,
        cards: (db.getActiveCards(uid) || []).length,
        isOnline: primaryRoom.connectedClients.has(uid)
      });
    });
  }

  const txs = db.getTransactions() || [];
  for (const tx of txs) {
    const uid = String(tx.userId);
    if (tx.username) knownUsernames.set(uid, tx.username);
    if (!userMap.has(uid)) {
      userMap.set(uid, {
        id: uid,
        username: tx.username || knownUsernames.get(uid) || `User_${uid.slice(-4)}`,
        balance: Number(db.getBalance(uid) || 0),
        bonusBalance: typeof db.getBonusBalance === 'function' ? Number(db.getBonusBalance(uid) || 0) : 0,
        cards: (db.getActiveCards(uid) || []).length,
        isOnline: primaryRoom.connectedClients.has(uid)
      });
    }
  }

  primaryRoom.connectedClients.forEach((p: any, uid: string) => {
    if (p.username) knownUsernames.set(uid, p.username);
    userMap.set(uid, {
      id: uid,
      username: p.username || knownUsernames.get(uid) || `Player`,
      balance: Number(db.getBalance(uid) || 0),
      bonusBalance: typeof db.getBonusBalance === 'function' ? Number(db.getBonusBalance(uid) || 0) : 0,
      cards: (db.getActiveCards(uid) || []).length,
      isOnline: true
    });
  });

  return Array.from(userMap.values());
}

// Helper to completely remove rejected transactions from memory and MongoDB
async function discardTransactionCompletely(txId: string) {
  const rawDb = db as any;
  lockedWithdrawalIds.delete(txId);

  if (Array.isArray(rawDb.transactions)) {
    const idx = rawDb.transactions.findIndex((t: any) => String(t.id) === txId);
    if (idx > -1) rawDb.transactions.splice(idx, 1);
  }

  const txList = db.getTransactions();
  if (Array.isArray(txList)) {
    const idx = txList.findIndex((t: any) => String(t.id) === txId);
    if (idx > -1) txList.splice(idx, 1);
  }

  if (typeof rawDb.saveTransactions === 'function') {
    rawDb.saveTransactions((db.getTransactions() || []).filter((t: any) => String(t.id) !== txId));
  }

  try {
    for (const modelName of Object.keys(mongoose.models)) {
      const model = mongoose.models[modelName];
      if (model.schema.path('id') && model.schema.path('status')) {
        await model.deleteMany({ id: txId });
      }
      if (model.schema.path('transactions')) {
        await model.updateMany({}, { $pull: { transactions: { id: txId } } });
      }
    }
  } catch (e) {}
}

// --- EXPRESS ROUTES ---
app.get('/api/admin/config', (_req, res) => {
  const s = (db.getSettings() || {}) as any;
  res.json({
    ...s,
    minDeposit: Number(s.minDeposit ?? customLimits.minDeposit ?? 50),
    minWithdrawal: Number(s.minWithdrawal ?? customLimits.minWithdrawal ?? 100),
    systemWinEnabled: primaryRoom.systemWinEnabled,
    gamesPlayedCount: primaryRoom.gamesPlayedCount
  });
});

app.post('/api/admin/config', (req, res) => {
  if (typeof req.body.systemWinEnabled === 'boolean') {
    primaryRoom.setSystemWin(req.body.systemWinEnabled);
  }

  if (req.body.minDeposit !== undefined) {
    customLimits.minDeposit = Math.max(1, Number(req.body.minDeposit));
  }
  if (req.body.minWithdrawal !== undefined) {
    customLimits.minWithdrawal = Math.max(1, Number(req.body.minWithdrawal));
  }

  primaryRoom.updateConfig(
    Number(req.body.lobbyDuration),
    Number(req.body.cardPrice),
    Number(req.body.minCardsToStart),
    Number(req.body.systemPercentage),
    Number(req.body.ballCalloutSpeed),
    req.body.systemWinEnabled
  );

  db.saveSettings(
    Number(req.body.lobbyDuration),
    Number(req.body.cardPrice),
    Number(req.body.minCardsToStart),
    Number(req.body.systemPercentage),
    Number(req.body.ballCalloutSpeed),
    Number(req.body.referralBonusAmount),
    Number(req.body.wageringMultiplier)
  );

  const s = db.getSettings() as any;
  if (s && typeof s === 'object') {
    s.minDeposit = customLimits.minDeposit;
    s.minWithdrawal = customLimits.minWithdrawal;
  }

  res.json({
    success: true,
    systemWinEnabled: primaryRoom.systemWinEnabled,
    minDeposit: customLimits.minDeposit,
    minWithdrawal: customLimits.minWithdrawal
  });
});

app.post('/api/admin/system-win', (req, res) => {
  const nextState = typeof req.body.enabled === 'boolean'
    ? req.body.enabled
    : !primaryRoom.systemWinEnabled;

  primaryRoom.setSystemWin(nextState);
  res.json({
    success: true,
    systemWinEnabled: primaryRoom.systemWinEnabled,
    gamesPlayedCount: primaryRoom.gamesPlayedCount,
    isSystemWinRound: primaryRoom.isSystemWinRound()
  });
});

app.get('/api/admin/stats', (_req, res) => {
  const todayKey = new Date().toISOString().slice(0, 10);
  res.json({
    activePlayers: primaryRoom.connectedClients.size,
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
      balance: db.getBalance(p.userId),
      bonusBalance: typeof db.getBonusBalance === 'function' ? db.getBonusBalance(p.userId) : 0,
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

  if (req.body.username) {
    knownUsernames.set(userId, String(req.body.username));
  }

  if (req.body.mainBalance !== undefined) {
    db.setBalance(userId, Math.max(0, Number(req.body.mainBalance)));
  }

  if (req.body.bonusBalance !== undefined && typeof db.setBonusBalance === 'function') {
    db.setBonusBalance(userId, Math.max(0, Number(req.body.bonusBalance)));
  }

  const updatedMain = db.getBalance(userId);
  const updatedBonus = typeof db.getBonusBalance === 'function' ? db.getBonusBalance(userId) : 0;

  notifyUserBalanceAndLock(userId);

  res.json({
    success: true,
    userId,
    balance: updatedMain,
    bonusBalance: updatedBonus
  });
});

app.get('/api/payment-methods', (_req, res) => {
  const s = (db.getSettings() || {}) as any;
  const minDeposit = Number(s.minDeposit ?? customLimits.minDeposit ?? 50);
  const minWithdrawal = Number(s.minWithdrawal ?? customLimits.minWithdrawal ?? 100);
  const accounts = (db.getPaymentAccounts() || []).map((a: any) => ({
    ...a,
    minDeposit,
    minWithdrawal
  }));
  res.json({ accounts, minDeposit, minWithdrawal });
});

app.post('/api/admin/payment-methods', (req, res) => {
  const a = db.getPaymentAccounts();
  const n = {
    id: Date.now().toString(),
    type: req.body.type || 'DEPOSIT',
    provider: req.body.provider,
    accountNumber: req.body.accountNumber,
    accountName: req.body.accountName,
    instructions: req.body.instructions,
    isActive: true
  };
  a.push(n);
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

// ONLY RETURN ACCEPTED (APPROVED) TRANSACTIONS IN ADMIN HISTORY
app.get('/api/admin/transactions/history', (_req, res) => {
  res.json({ transactions: db.getTransactions().filter((t: any) => t.status === 'APPROVED') });
});

// --- STRICT DEPOSIT VALIDATION + CUSTOM MINIMUM DEPOSIT ROUTE ---
app.post('/api/wallet/deposit', (req, res) => {
  const uid = String(req.body.userId);
  const amount = Number(req.body.amount);
  const transactionRef = String(req.body.transactionRef || '').trim();
  const screenshot = req.body.screenshot || null;

  const s = (db.getSettings() || {}) as any;
  const minDeposit = Number(s.minDeposit ?? customLimits.minDeposit ?? 50);

  if (!amount || amount < minDeposit) {
    return res.status(400).json({
      error: `Minimum deposit amount is ${minDeposit} ETB.`
    });
  }

  if (!transactionRef && !screenshot) {
    return res.status(400).json({
      error: 'Strict Verification Required: You must provide either a Transaction ID or upload a Payment Screenshot.'
    });
  }

  if (req.body.username) knownUsernames.set(uid, req.body.username);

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

// --- STRICT WITHDRAWAL VALIDATION + IMMEDIATE BALANCE ESCROW & ACCOUNT LOCK ---
app.post('/api/wallet/withdraw', (req, res) => {
  const uid = String(req.body.userId);
  const amount = Number(req.body.amount);

  // 1. Block duplicate pending withdrawal requests
  if (primaryRoom.hasPendingWithdrawal(uid)) {
    return res.status(400).json({
      error: 'You already have a pending withdrawal request. Your account is locked until admin review.'
    });
  }

  // 2. Block withdrawal if the player currently holds active Bingo cards in a round
  const activeCards = db.getActiveCards(uid) || [];
  if (activeCards.length > 0) {
    return res.status(400).json({
      error: 'Cannot request a withdrawal while you have active cards in a round.'
    });
  }

  const s = (db.getSettings() || {}) as any;
  const minWithdrawal = Number(s.minWithdrawal ?? customLimits.minWithdrawal ?? 100);

  if (!amount || amount < minWithdrawal) {
    return res.status(400).json({
      error: `Minimum withdrawal amount is ${minWithdrawal} ETB.`
    });
  }

  const currentBalance = Number(db.getBalance(uid) || 0);
  if (currentBalance < amount) {
    return res.status(400).json({
      error: 'Insufficient cash balance for this withdrawal.'
    });
  }

  if (req.body.username) knownUsernames.set(uid, req.body.username);

  // 3. Immediately lock/deduct the withdrawal amount from the player's cash balance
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
  } as any);

  // 4. Push live updated balance & lock state to player's WebSocket immediately
  notifyUserBalanceAndLock(uid);
  primaryRoom.broadcastPlayerList();

  res.json({ success: true, balance: newBalance, accountLocked: true });
});

// --- APPROVE OR REJECT (WITH AUTOMATIC REFUND OF LOCKED WITHDRAWALS) ---
app.post('/api/admin/transactions/:id/:action', async (req, res) => {
  const txId = String(req.params.id);
  const action = String(req.params.action);

  const existingTx = (db.getTransactions() || []).find((t: any) => String(t.id) === txId) as any;
  if (!existingTx) {
    return res.status(404).json({ error: 'Transaction not found' });
  }

  const uid = String(existingTx.userId);
  const wasBalanceLocked = Boolean(existingTx.balanceLocked || lockedWithdrawalIds.has(txId));

  // If REJECTED: Refund locked withdrawal balance back to player, then delete the rejected record
  if (action !== 'approve') {
    if (existingTx.type === 'WITHDRAW' && wasBalanceLocked) {
      const cur = Number(db.getBalance(uid) || 0);
      db.setBalance(uid, Number((cur + Number(existingTx.amount || 0)).toFixed(2)));
    }
    await discardTransactionCompletely(txId);
    notifyUserBalanceAndLock(uid);
    primaryRoom.broadcastPlayerList();
    return res.json({ success: true, discarded: true });
  }

  // If APPROVED:
  const tx = db.updateTransactionStatus(txId, 'APPROVED');
  lockedWithdrawalIds.delete(txId);

  if (tx) {
    const cur = Number(db.getBalance(uid) || 0);
    if (tx.type === 'DEPOSIT') {
      db.setBalance(uid, Number((cur + Number(tx.amount || 0)).toFixed(2)));
    } else if (tx.type === 'WITHDRAW' && !wasBalanceLocked) {
      // Fallback only for legacy pending withdrawals created before balance locking was active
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
  ws.on('pong', () => { (ws as any).isAlive = true; });

  ws.on('message', (msg: string) => {
    try {
      const { type, data } = JSON.parse(msg.toString());
      if (type === 'PING') return ws.send(JSON.stringify({ type: 'PONG' }));

      if (type === 'AUTH') {
        authUserId = String(data?.userId || data?.id);
        const uname = data?.username || data?.first_name || `Player`;
        knownUsernames.set(authUserId, uname);
        primaryRoom.handlePlayerJoin(authUserId, uname, ws);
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

// --- TELEGRAM BOT ENGINE WITH QUICK-ACCESS MENU BUTTONS ---
const botToken = process.env.BOT_TOKEN;
const WEB_APP_URL = 'https://gojobingo.vercel.app';

if (botToken) {
  // @ts-ignore
  const TelegramBot = require('node-telegram-bot-api');
  const bot = new TelegramBot(botToken, { polling: true });

  const persistentMenuKeyboard = {
    keyboard: [
      [{ text: '🎮 Play' }],
      [{ text: '💳 Deposit' }, { text: '🏦 Withdraw' }],
      [{ text: '📖 Instructions (Guide)' }, { text: '📞 Support' }]
    ],
    resize_keyboard: true,
    is_persistent: true
  };

  bot.onText(/\/start(?:\s+(.+))?/, async (msg: any, match: any) => {
    const chatId = msg.chat.id;
    const userId = String(msg.from.id);
    const username = msg.from.username ? `@${msg.from.username}` : (msg.from.first_name || 'Player');
    knownUsernames.set(userId, username);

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
              `🎉 *Referral Reward!*\n\n${username} joined using your invite link.\n\n💰 *+${reward} ETB* bonus cash has been credited to your locked wallet! Play cards to unlock it to real cash.`,
              { parse_mode: 'Markdown' }
            );
          } catch (err) {}
        }
      }
    }

    await bot.sendMessage(
      chatId,
      `👋 *Welcome to Gojjo Bingo (ጎጆ ቢንጎ)!*\n\nUse the menu buttons below for quick access to **Play**, **Deposit**, **Withdraw**, or view the **Instructions (Guide)**.`,
      {
        parse_mode: 'Markdown',
        reply_markup: persistentMenuKeyboard
      }
    );

    await bot.sendMessage(
      chatId,
      `🎮 Tap **PLAY NOW** below to enter the live Bingo room and win real cash prizes (ሽልማቶችን)!`,
      {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: '🎮 PLAY NOW', web_app: { url: WEB_APP_URL } }]
          ]
        }
      }
    );
  });

  bot.onText(/\/help/, (msg: any) => {
    bot.sendMessage(msg.chat.id, '📞 Customer Support: @kirubel2005\n\nIf you have any issues with deposits or withdrawals, please contact support.');
  });

  bot.on('message', async (msg: any) => {
    const content = (msg.text || msg.caption || '').trim();
    const chatId = msg.chat.id;
    const userId = String(msg.from?.id || '');

    if (content === '🎮 Play') {
      return bot.sendMessage(chatId, '🎮 *Gojjo Bingo Live Room*\n\nTap below to pick your cards and play:', {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[{ text: '🚀 Launch Gojjo Bingo', web_app: { url: WEB_APP_URL } }]]
        }
      });
    }

    if (content === '💳 Deposit') {
      const s = (db.getSettings() || {}) as any;
      const minDep = Number(s.minDeposit ?? customLimits.minDeposit ?? 50);
      const depositAccounts = (db.getPaymentAccounts() || []).filter((a: any) => a.type === 'DEPOSIT');
      const accountsText = depositAccounts.length > 0
        ? depositAccounts.map((a: any) => `• *${a.provider}*: \`${a.accountNumber}\` (${a.accountName})`).join('\n')
        : '• Open the Web App Cashier to view active deposit accounts.';

      return bot.sendMessage(
        chatId,
        `💳 *Deposit Instructions*\n\n` +
        `• *Minimum Deposit:* ${minDep} ETB\n\n` +
        `*Available Accounts:*\n${accountsText}\n\n` +
        `1. Transfer your deposit amount to one of the accounts above.\n` +
        `2. Open the game, tap your **Wallet / Cashier**, and submit either your **Transaction Ref (ID)** or upload a **Payment Screenshot**.`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '💳 Open Cashier in App', web_app: { url: WEB_APP_URL } }]]
          }
        }
      );
    }

    if (content === '🏦 Withdraw') {
      const s = (db.getSettings() || {}) as any;
      const minWith = Number(s.minWithdrawal ?? customLimits.minWithdrawal ?? 100);
      const currentBal = Number(db.getBalance(userId) || 0).toFixed(2);

      return bot.sendMessage(
        chatId,
        `🏦 *Withdraw Winnings*\n\n` +
        `• *Your Cash Balance:* ${currentBal} ETB\n` +
        `• *Minimum Withdrawal:* ${minWith} ETB\n\n` +
        `1. Tap the button below to open Gojjo Bingo.\n` +
        `2. Open the **Cashier** and switch to the **Withdraw** tab.\n` +
        `3. Select your payment method, enter your Account Name & Phone/Account Number, and submit.`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '🏦 Open Withdrawal Cashier', web_app: { url: WEB_APP_URL } }]]
          }
        }
      );
    }

    if (content === '📖 Instructions (Guide)') {
      const s = (db.getSettings() || {}) as any;
      const minDep = Number(s.minDeposit ?? customLimits.minDeposit ?? 50);
      const minWith = Number(s.minWithdrawal ?? customLimits.minWithdrawal ?? 100);
      const cardStake = Number(s.cardPrice || primaryRoom.cardPrice || 10);

      return bot.sendMessage(
        chatId,
        `📖 *Gojjo Bingo (ጎጆ ቢንጎ) – Complete Guide*\n\n` +
        `1️⃣ *Select Cards:* During the lobby countdown, pick between 1 and 4 Bingo cards (${cardStake} ETB per card).\n` +
        `2️⃣ *Match Numbers:* Once the round starts, numbers (1–75) are called automatically.\n` +
        `3️⃣ *Claim Bingo:* Complete a horizontal, vertical, diagonal, or 4-corners line first and tap **BINGO** to win the Net Prize Pool!\n` +
        `4️⃣ *Deposits & Withdrawals:* Minimum deposit is *${minDep} ETB* (requires Transaction ID or receipt screenshot). Minimum withdrawal is *${minWith} ETB*.\n` +
        `5️⃣ *Invite & Earn:* Share your referral link from your profile to earn bonus balance!`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '🎮 Play Gojjo Bingo Now', web_app: { url: WEB_APP_URL } }]]
          }
        }
      );
    }

    if (content === '📞 Support') {
      return bot.sendMessage(
        chatId,
        `📞 *Customer Support*\n\nFor fast help with deposits, withdrawals, or game questions, contact our support team: @kirubel2005`
      );
    }

    if (content.startsWith('/post')) {
      const parts = content.split(' ');
      const password = parts[1];
      const actualMessage = parts.slice(2).join(' ');

      if (password !== 'gojjoadmin') {
        return bot.sendMessage(chatId, '❌ Unauthorized. Format: /post gojjoadmin [message or image caption]');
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
            await bot.sendMessage(targetChatId, `📢 **Update:**\n\n${actualMessage}`, { parse_mode: 'Markdown' });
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