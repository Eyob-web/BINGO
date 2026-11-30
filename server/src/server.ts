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
      username: string;
      phoneNumber: string;
      balance: number;
      bonusBalance: number;
      cards: number;
      isOnline: boolean;
    }
  >();

  const allBalances = db.getAllBalances();
  Object.keys(allBalances).forEach(uid => {
    userMap.set(uid, {
      id: uid,
      username: knownUsernames.get(uid) || `User_${uid.slice(-4)}`,
      phoneNumber: db.getPhoneNumber(uid),
      balance: Number(db.getBalance(uid) || 0),
      bonusBalance: Number(db.getBonusBalance(uid) || 0),
      cards: (db.getActiveCards(uid) || []).length,
      isOnline: primaryRoom.connectedClients.has(uid)
    });
  });

  const txs = db.getTransactions() || [];
  for (const tx of txs) {
    const uid = String(tx.userId);
    if (tx.username) knownUsernames.set(uid, tx.username);
    if (!userMap.has(uid)) {
      userMap.set(uid, {
        id: uid,
        username: tx.username || knownUsernames.get(uid) || `User_${uid.slice(-4)}`,
        phoneNumber: db.getPhoneNumber(uid),
        balance: Number(db.getBalance(uid) || 0),
        bonusBalance: Number(db.getBonusBalance(uid) || 0),
        cards: (db.getActiveCards(uid) || []).length,
        isOnline: primaryRoom.connectedClients.has(uid)
      });
    }
  }

  primaryRoom.connectedClients.forEach((p: any, uid: string) => {
    if (p.username) knownUsernames.set(uid, p.username);
    userMap.set(uid, {
      id: uid,
      username: p.username || knownUsernames.get(uid) || 'Player',
      phoneNumber: db.getPhoneNumber(uid),
      balance: Number(db.getBalance(uid) || 0),
      bonusBalance: Number(db.getBonusBalance(uid) || 0),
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
    systemWinEnabled: primaryRoom.systemWinEnabled,
    gamesPlayedCount: primaryRoom.gamesPlayedCount
  });
});

app.post('/api/admin/config', (req, res) => {
  if (typeof req.body.systemWinEnabled === 'boolean') {
    primaryRoom.setSystemWin(req.body.systemWinEnabled);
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
          : undefined
    }
  );

  res.json({
    success: true,
    ...db.getSettings(),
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
      let totalBonusPercent = 0;

      if (!db.hasClaimedFirstDeposit(uid)) {
        db.markFirstDepositClaimed(uid);
        totalBonusPercent += Number(s.firstDepositBonusPercent || 0);
      }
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

  const persistentMenuKeyboard = {
    keyboard: [
      [{ text: '🎮 Play (መጫወት)' }],
      [{ text: '💳 Deposit (ገቢ)' }, { text: '🏦 Withdraw (ወጪ)' }],
      [{ text: '📖 Instructions (አጠቃቀም)' }, { text: '📞 Support ( እርዳታ )' }]
    ],
    resize_keyboard: true,
    is_persistent: true
  };

  const shareContactKeyboard = {
    keyboard: [[{ text: '📱 Share Contact (ስልክ ቁጥር ያጋሩ)', request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true
  };

  const sendMainWelcome = async (chatId: number, extraLine: string = '') => {
    await bot.sendMessage(
      chatId,
      `👋 *Welcome to Musika Bingo (ሙዚቃ ቢንጎ)!*\n\nUse the menu buttons below for quick access to **Play**, **Deposit**, **Withdraw**, or view the **Instructions (Guide)**.\nእንኳን ደህና መጣቹ ወደ ሙዚቃ ቢንጎ Menu የሚለውን ቁልፍ በመጠቀም ፈጣን አገልግሎቶች ማግኘት ይችላሉ ( ገቢ ፥ ወጪ ፥ አጠቃቀም ፥ እርዳታ )${extraLine}`,
      {
        parse_mode: 'Markdown',
        reply_markup: persistentMenuKeyboard
      }
    );

    await bot.sendMessage(
      chatId,
      `🎮 Tap **PLAY NOW** below to enter the live Bingo room and win real cash prizes (ሽልማቶችን)!\n🎮 PLAY NOW ሚለውን በመንካት ወደ ጨዋታው ቀጥታ በመግባት ትክክለኛ ገንዘብ ያሸንፉ`,
      {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[{ text: '🎮 PLAY NOW ( አሁን ለመጫወት )', web_app: { url: WEB_APP_URL } }]]
        }
      }
    );
  };

  bot.onText(/\/start(?:\s+(.+))?/, async (msg: any, match: any) => {
    const chatId = msg.chat.id;
    const userId = String(msg.from.id);
    const username = msg.from.username ? `@${msg.from.username}` : msg.from.first_name || 'Player';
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

    if (!db.hasPhoneNumber(userId)) {
      return bot.sendMessage(
        chatId,
        `📱 *Quick Verification Required*\n\nPlease tap the **Share Contact** button below to verify your account and unlock Musika Bingo.\n\nእባክዎን አካውንትዎን ለማረጋገጥ እና ጨዋታውን ለመጀመር ከታች ያለውን **Share Contact (ስልክ ቁጥር ያጋሩ)** ቁልፍ ይንኩ።`,
        {
          parse_mode: 'Markdown',
          reply_markup: shareContactKeyboard
        }
      );
    }

    const welcome = db.claimWelcomeBonus(userId);
    const welcomeBonusLine = welcome.claimed
      ? `\n\n🎁 *New User Bonus:* +${welcome.amount} ETB has been added to your Bonus Wallet!`
      : '';

    await sendMainWelcome(chatId, welcomeBonusLine);
  });

  bot.on('contact', async (msg: any) => {
    const chatId = msg.chat.id;
    const userId = String(msg.from.id);
    const contact = msg.contact;

    if (!contact || String(contact.user_id) !== userId) {
      return bot.sendMessage(
        chatId,
        '❌ Please use the **Share Contact** button below to share your own phone number.',
        { parse_mode: 'Markdown', reply_markup: shareContactKeyboard }
      );
    }

    db.setPhoneNumber(userId, contact.phone_number);
    const welcome = db.claimWelcomeBonus(userId);
    const welcomeBonusLine = welcome.claimed
      ? `\n\n🎁 *New User Bonus:* +${welcome.amount} ETB has been added to your Bonus Wallet!`
      : '';

    await bot.sendMessage(
      chatId,
      `✅ *Phone Number Verified!* (${contact.phone_number})\nስልክ ቁጥርዎ በተሳካ ሁኔታ ተረጋግጧል።`,
      { parse_mode: 'Markdown' }
    );

    await sendMainWelcome(chatId, welcomeBonusLine);
  });

  bot.onText(/\/help/, (msg: any) => {
    bot.sendMessage(
      msg.chat.id,
      '📞 Customer Support: @kirubel2005\n\nIf you have any issues with deposits or withdrawals, please contact support. ምንም አይነት ጥያቄ ወይም አስተያየት ካሎት በ @kirubel2005 ቴሌግራም አካውንት ማናገር ይችላሉ'
    );
  });

  bot.on('message', async (msg: any) => {
    if (msg.contact) return;
    const content = (msg.text || msg.caption || '').trim();
    const chatId = msg.chat.id;
    const userId = String(msg.from?.id || '');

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
            `📱 *Account Security Update (Musika Bingo)*\n\nPlease tap the **Share Contact** button below to verify your phone number for faster deposits, withdrawals, and account security.\n\nፈጣን ገቢ እና ወጪ ለማግኘት እባክዎን ከታች ያለውን **Share Contact (ስልክ ቁጥር ያጋሩ)** ቁልፍ በመንካት ስልክ ቁጥርዎን ያረጋግጡ።`,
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
        `📱 Please share your phone number first using the button below to continue.\nእባክዎን ለመቀጠል ከታች ያለውን ቁልፍ በመንካት ስልክ ቁጥርዎን ያጋሩ።`,
        { reply_markup: shareContactKeyboard }
      );
    }

    if (content.startsWith('🎮 Play')) {
      return bot.sendMessage(chatId, '🎮 *Musika Bingo Live Room*\n\nTap below to pick your cards and play:', {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [[{ text: '🚀 Launch Musika Bingo', web_app: { url: WEB_APP_URL } }]]
        }
      });
    }

    if (content.startsWith('💳 Deposit')) {
      const s = db.getSettings();
      const minDep = Number(s.minDeposit ?? 50);
      const depositAccounts = (db.getPaymentAccounts() || []).filter((a: any) => a.type === 'DEPOSIT');
      const accountsText =
        depositAccounts.length > 0
          ? depositAccounts.map((a: any) => `• *${a.provider}*: \`${a.accountNumber}\` (${a.accountName})`).join('\n')
          : '• Open the Web App Cashier to view active deposit accounts.';

      return bot.sendMessage(
        chatId,
        `💳 *Deposit Instructions*\n\n` +
          `• *Minimum Deposit:* ${minDep} ETB\n\n` +
          `*Available Accounts:*\n${accountsText}\n\n` +
          `1. Transfer your deposit amount to one of the accounts above.\n` +
          `2. Open the game, tap your **Wallet / Cashier**, and submit either your **Transaction Ref (ID)** or upload a **Payment Screenshot**.\n\n` +
          `💳 ገንዘብ ገቢ አደራረግ\n\n` +
          `• ትንሹ ገቢ ማረግ ሚቻለው ፡ ${minDep} ብር ነው\n\n` +
          `1፥ ገቢ ሚደረግበት አካውንት ትመርጣላቹ ፡\n${accountsText}\n\n` +
          `2፥ ገቢ ማድረግ ምትፈልጉትን ገንዘብ ከላይ ባለው አካውንት ማስገባት\n\n` +
          `3፥ 🎮 PLAY NOW በምንካት ወደ ውስጥ ይገቡና " + " ይቺን ምልክት ወይም "Deposit" ሚለውን መንካት\n\n` +
          `4፥ ሚሞላ ቦታ ይመጣል\n` +
          `- የመጀመሪያው ላይ ያስገባቹትን ገንዘብ መጠን መሙላት\n` +
          `- ሁለተኛው ላይ የክፍያ አማራጭ መምረጥ\n` +
          `- እዚ ጋር ክፈለጋቹ ደረሰኝ ቁጥር አስገቡ ካልሆን እሱን ዘላቹት ቀፃዩ ላይ በመሄድ የከፈላቹበትን ፎቶ (Screenshot) ማስገባት\n` +
          `- submit ሚለውን መንካት`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '💳 Open Cashier in App', web_app: { url: WEB_APP_URL } }]]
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

    if (content.startsWith('📖 Instructions')) {
      const s = db.getSettings();
      const minDep = Number(s.minDeposit ?? 50);
      const minWith = Number(s.minWithdrawal ?? 100);
      const cardStake = Number(s.cardPrice || primaryRoom.cardPrice || 10);

      return bot.sendMessage(
        chatId,
        `📖 *Musika Bingo (ሙዚቃ ቢንጎ) – Complete Guide*\n\n` +
          `1️⃣ *Select Cards:* During the lobby countdown, pick between 1 and 4 Bingo cards (${cardStake} ETB per card).\n` +
          `2️⃣ *Match Numbers:* Once the round starts, numbers (1–75) are called automatically.\n` +
          `3️⃣ *Claim Bingo:* Complete a horizontal, vertical, diagonal, or 4-corners line first and tap **BINGO** to win the Net Prize Pool!\n` +
          `4️⃣ *Deposits & Withdrawals:* Minimum deposit is *${minDep} ETB* (requires Transaction ID or receipt screenshot). Minimum withdrawal is *${minWith} ETB*.\n` +
          `5️⃣ *Invite & Earn:* Share your referral link from your profile to earn bonus balance!`,
        {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [[{ text: '🎮 Play Musika Bingo Now', web_app: { url: WEB_APP_URL } }]]
          }
        }
      );
    }

    if (content.startsWith('📞 Support')) {
      return bot.sendMessage(
        chatId,
        `📞 *Customer Support*\n\nFor fast help with deposits, withdrawals, or game questions, contact our support team: @kirubel2005`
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