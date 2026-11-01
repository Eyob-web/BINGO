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

// Track daily house profit by date (YYYY-MM-DD) in memory without touching MongoDB schema
const dailyHouseProfitMap: Record<string, number> = {};
const knownUsernames: Map<string, string> = new Map();

if (typeof db.addHouseProfit === 'function') {
  const originalAddHouseProfit = db.addHouseProfit.bind(db);
  db.addHouseProfit = (amount: number) => {
    originalAddHouseProfit(amount);
    const todayKey = new Date().toISOString().slice(0, 10);
    dailyHouseProfitMap[todayKey] = (dailyHouseProfitMap[todayKey] || 0) + Number(amount || 0);
  };
}

export const primaryRoom = new BingoRoom('room_1');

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

  primaryRoom.connectedClients.forEach((p, uid) => {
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
    Number(req.body.referralBonusAmount),
    Number(req.body.wageringMultiplier)
  );

  res.json({ success: true, systemWinEnabled: primaryRoom.systemWinEnabled }); 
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
    players: Array.from(primaryRoom.connectedClients.values()).map(p => ({ 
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

  const connectedPlayer = primaryRoom.connectedClients.get(userId);
  if (connectedPlayer && connectedPlayer.ws.readyState === WebSocket.OPEN) {
    connectedPlayer.ws.send(JSON.stringify({
      type: 'BALANCE_UPDATED',
      data: {
        balance: updatedMain,
        mainBalance: updatedMain,
        bonusBalance: updatedBonus
      }
    }));
  }

  res.json({
    success: true,
    userId,
    balance: updatedMain,
    bonusBalance: updatedBonus
  });
});

app.get('/api/payment-methods', (_req, res) => res.json({ accounts: db.getPaymentAccounts() }));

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
  const i = a.findIndex(x => String(x.id) === String(req.params.id)); 
  if (i > -1) { 
    a[i] = { ...a[i], ...req.body }; 
    db.savePaymentAccounts(a); 
    res.json({ success: true }); 
  } else {
    res.status(404).json({ error: 'Not found' }); 
  }
});

app.delete('/api/admin/payment-methods/:id', (req, res) => { 
  db.savePaymentAccounts(db.getPaymentAccounts().filter(a => String(a.id) !== String(req.params.id))); 
  res.json({ success: true }); 
});

app.get('/api/admin/transactions/pending', (_req, res) => {
  res.json({ transactions: db.getTransactions().filter(t => t.status === 'PENDING') });
});

app.get('/api/admin/transactions/history', (_req, res) => {
  res.json({ transactions: db.getTransactions().filter(t => t.status !== 'PENDING') });
});

// --- STRICT DEPOSIT VALIDATION ROUTE ---
app.post('/api/wallet/deposit', (req, res) => { 
  const uid = String(req.body.userId);
  const transactionRef = String(req.body.transactionRef || '').trim();
  const screenshot = req.body.screenshot || null;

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
    amount: Number(req.body.amount), 
    paymentMethod: req.body.paymentMethod, 
    transactionRef: transactionRef, 
    screenshot: screenshot, 
    status: 'PENDING', 
    createdAt: new Date().toISOString() 
  }); 

  res.json({ success: true }); 
});

app.post('/api/wallet/withdraw', (req, res) => { 
  const uid = String(req.body.userId);
  if (req.body.username) knownUsernames.set(uid, req.body.username);
  db.addTransaction({ 
    id: Date.now().toString(), 
    userId: uid, 
    username: req.body.username || 'Player', 
    type: 'WITHDRAW', 
    amount: Number(req.body.amount), 
    paymentMethod: req.body.paymentMethod, 
    accountDetails: req.body.accountDetails || '', 
    status: 'PENDING', 
    createdAt: new Date().toISOString() 
  }); 
  res.json({ success: true }); 
});

app.post('/api/admin/transactions/:id/:action', (req, res) => {
  const tx = db.updateTransactionStatus(
    String(req.params.id), 
    String(req.params.action) === 'approve' ? 'APPROVED' : 'REJECTED'
  );
  if (tx && String(req.params.action) === 'approve') {
    const cur = db.getBalance(tx.userId); 
    const up = tx.type === 'DEPOSIT' ? cur + tx.amount : Math.max(0, cur - tx.amount);
    db.setBalance(tx.userId, up);
    const p = primaryRoom.connectedClients.get(String(tx.userId)); 
    if (p && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(JSON.stringify({ type: 'BALANCE_UPDATED', data: { balance: up } }));
    }
  }
  res.json({ success: true });
});

app.post('/api/admin/room/reset', (_req, res) => { 
  primaryRoom.resetToLobby(true); 
  res.json({ success: true }); 
});

app.get('/api/user/profile/:userId', (req, res) => {
  const profile = db.getUserProfile(req.params.userId);
  res.json(profile);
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
  wss.clients.forEach((ws) => { 
    if ((ws as any).isAlive === false) return ws.terminate(); 
    (ws as any).isAlive = false; 
    ws.ping(); 
  }); 
}, 15000);

// --- TELEGRAM BOT ENGINE ---
const botToken = process.env.BOT_TOKEN;
if (botToken) {
  // @ts-ignore
  const TelegramBot = require('node-telegram-bot-api');
  const bot = new TelegramBot(botToken, { polling: true });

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

    bot.sendMessage(chatId, "👋 Welcome to Gojjo Bingo!\n\nTap the **PLAY NOW** button below to open the game.", {
       reply_markup: { inline_keyboard: [[{ text: "🎮 PLAY NOW", web_app: { url: "https://gojobingo.vercel.app" } }]] }
    });
  });

  bot.onText(/\/help/, (msg: any) => {
    bot.sendMessage(msg.chat.id, "📞 Customer Support: @kirubel2005\n\nIf you have any issues with deposits or withdrawals, please contact support.");
  });

  bot.on('message', async (msg: any) => {
    const content = msg.text || msg.caption || '';
    
    if (content.startsWith('/post')) {
      const parts = content.split(' ');
      const password = parts[1];
      const actualMessage = parts.slice(2).join(' ');

      if (password !== 'gojjoadmin') {
         return bot.sendMessage(msg.chat.id, "❌ Unauthorized. Format: /post gojjoadmin [message or image caption]");
      }

      const allUsers = db.getAllChatIds();
      let sentCount = 0;
      bot.sendMessage(msg.chat.id, `🚀 Broadcasting to ${allUsers.length} users...`);
      
      for (const chatId of allUsers) {
        try {
          if (msg.photo) {
             const photoId = msg.photo[msg.photo.length - 1].file_id;
             await bot.sendPhoto(chatId, photoId, { caption: actualMessage, parse_mode: 'Markdown' });
          } else if (msg.video) {
             const videoId = msg.video.file_id;
             await bot.sendVideo(chatId, videoId, { caption: actualMessage, parse_mode: 'Markdown' });
          } else {
             await bot.sendMessage(chatId, `📢 **Update:**\n\n${actualMessage}`, { parse_mode: 'Markdown' });
          }
          sentCount++;
        } catch (err) { }
      }
      bot.sendMessage(msg.chat.id, `✅ Broadcast complete! Delivered to ${sentCount} users.`);
    }
  });
}

const PORT = Number(process.env.PORT) || 4000;
initDatabase().then(() => { 
  server.listen(PORT, '0.0.0.0', () => console.log('Server running on port ' + PORT)); 
});