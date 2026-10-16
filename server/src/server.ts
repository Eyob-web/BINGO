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

export const primaryRoom = new BingoRoom('room_1');

// --- EXPRESS ROUTES ---
app.get('/api/admin/config', (_req, res) => { const s = db.getSettings(); res.json(s); });
app.post('/api/admin/config', (req, res) => { primaryRoom.updateConfig(Number(req.body.lobbyDuration), Number(req.body.cardPrice), Number(req.body.minCardsToStart), Number(req.body.systemPercentage), Number(req.body.ballCalloutSpeed)); res.json({ success: true }); });
app.get('/api/admin/stats', (_req, res) => { res.json({ activePlayers: primaryRoom.connectedClients.size, totalPool: primaryRoom.totalPool, currentRound: primaryRoom.status, remainingTime: primaryRoom.remainingTime, cardPrice: primaryRoom.cardPrice, ...db.getStats() }); });
app.get('/api/admin/players', (_req, res) => { res.json({ players: Array.from(primaryRoom.connectedClients.values()).map(p => ({ id: p.userId, username: p.username, balance: db.getBalance(p.userId), cards: db.getActiveCards(p.userId).length })) }); });
app.get('/api/payment-methods', (_req, res) => res.json({ accounts: db.getPaymentAccounts() }));
app.post('/api/admin/payment-methods', (req, res) => { const a = db.getPaymentAccounts(); const n = { id: Date.now().toString(), type: req.body.type || 'DEPOSIT', provider: req.body.provider, accountNumber: req.body.accountNumber, accountName: req.body.accountName, instructions: req.body.instructions, isActive: true }; a.push(n); db.savePaymentAccounts(a); res.json({ success: true }); });
app.put('/api/admin/payment-methods/:id', (req, res) => { const a = db.getPaymentAccounts(); const i = a.findIndex(x => String(x.id) === String(req.params.id)); if (i > -1) { a[i] = { ...a[i], ...req.body }; db.savePaymentAccounts(a); res.json({ success: true }); } else res.status(404).json({ error: 'Not found' }); });
app.delete('/api/admin/payment-methods/:id', (req, res) => { db.savePaymentAccounts(db.getPaymentAccounts().filter(a => String(a.id) !== String(req.params.id))); res.json({ success: true }); });
app.get('/api/admin/transactions/pending', (_req, res) => res.json({ transactions: db.getTransactions().filter(t => t.status === 'PENDING') }));
app.get('/api/admin/transactions/history', (_req, res) => res.json({ transactions: db.getTransactions().filter(t => t.status !== 'PENDING') }));
app.post('/api/wallet/deposit', (req, res) => { db.addTransaction({ id: Date.now().toString(), userId: String(req.body.userId), username: req.body.username || 'Player', type: 'DEPOSIT', amount: Number(req.body.amount), paymentMethod: req.body.paymentMethod, transactionRef: req.body.transactionRef || '', screenshot: req.body.screenshot || null, status: 'PENDING', createdAt: new Date().toISOString() }); res.json({ success: true }); });
app.post('/api/wallet/withdraw', (req, res) => { db.addTransaction({ id: Date.now().toString(), userId: String(req.body.userId), username: req.body.username || 'Player', type: 'WITHDRAW', amount: Number(req.body.amount), paymentMethod: req.body.paymentMethod, accountDetails: req.body.accountDetails || '', status: 'PENDING', createdAt: new Date().toISOString() }); res.json({ success: true }); });
app.post('/api/admin/transactions/:id/:action', (req, res) => {
  const tx = db.updateTransactionStatus(String(req.params.id), String(req.params.action) === 'approve' ? 'APPROVED' : 'REJECTED');
  if (tx && String(req.params.action) === 'approve') {
    const cur = db.getBalance(tx.userId); const up = tx.type === 'DEPOSIT' ? cur + tx.amount : Math.max(0, cur - tx.amount);
    db.setBalance(tx.userId, up);
    const p = primaryRoom.connectedClients.get(String(tx.userId)); if (p && p.ws.readyState === WebSocket.OPEN) p.ws.send(JSON.stringify({ type: 'BALANCE_UPDATED', data: { balance: up } }));
  }
  res.json({ success: true });
});
app.post('/api/admin/room/reset', (_req, res) => { primaryRoom.resetToLobby(true); res.json({ success: true }); });

// --- WEBSOCKET ENGINE ---
const wss = new WebSocketServer({ server });
wss.on('connection', (ws: WebSocket) => {
  let authUserId: string | null = null;
  (ws as any).isAlive = true; ws.on('pong', () => { (ws as any).isAlive = true; });
  ws.on('message', (msg: string) => {
    try {
      const { type, data } = JSON.parse(msg.toString());
      if (type === 'PING') return ws.send(JSON.stringify({ type: 'PONG' }));
      if (type === 'AUTH') { authUserId = String(data?.userId || data?.id); primaryRoom.handlePlayerJoin(authUserId, data?.username || data?.first_name || `Player`, ws); }
      if (type === 'SELECT_CARD' && authUserId) { const r = primaryRoom.handleSelectCard(authUserId, Number(data?.cardId)); if (!r.success && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ERROR', data: { message: r.error } })); }
      if (type === 'CLAIM_BINGO' && authUserId) { primaryRoom.claimBingo(authUserId, data?.cardIds || []); }
    } catch (err) {}
  });
  ws.on('close', () => { if (authUserId) { const p = primaryRoom.connectedClients.get(authUserId); if (p && p.ws === ws) primaryRoom.removePlayer(authUserId); } });
});
setInterval(() => { wss.clients.forEach((ws) => { if ((ws as any).isAlive === false) return ws.terminate(); (ws as any).isAlive = false; ws.ping(); }); }, 15000);

// --- TELEGRAM BOT ENGINE ---
const botToken = process.env.BOT_TOKEN;
if (botToken) {
  // THE ULTIMATE BYPASS: This completely hides the Telegram library from the strict 
  // TypeScript compiler. It hands the library directly to Node.js at runtime, 
  // ensuring the Constructor is loaded perfectly without any ".default" wrappers.
  const nativeRequire = typeof module !== 'undefined' && module.require ? module.require : require;
  const TelegramBot = nativeRequire('node-telegram-bot-api');

  const bot = new TelegramBot(botToken, { polling: true });

  bot.onText(/\/start/, (msg: any) => {
    if (msg.chat.type === 'private') {
      db.saveChatId(msg.chat.id); 
    }
    bot.sendMessage(msg.chat.id, "👋 Welcome to Gojjo Bingo!\n\nTap the **PLAY NOW** button below to open the game.", {
       reply_markup: { inline_keyboard: [[{ text: "🎮 PLAY NOW", web_app: { url: "https://gojobingo.vercel.app" } }]] }
    });
  });

  bot.onText(/\/help/, (msg: any) => {
    bot.sendMessage(msg.chat.id, "📞 Customer Support: @kirubel2005\n\nIf you have any issues with deposits or withdrawals, please contact support.");
  });

  bot.onText(/\/post (.+)/, async (msg: any, match: any) => {
    const text = match ? match[1] : '';
    const parts = text.split(' ');
    const password = parts[0];
    const actualMessage = parts.slice(1).join(' ');

    if (password !== 'gojjoadmin' || !actualMessage) {
       return bot.sendMessage(msg.chat.id, "❌ Unauthorized. Format: /post gojjoadmin [your message]");
    }

    const allUsers = db.getAllChatIds();
    let sentCount = 0;
    
    bot.sendMessage(msg.chat.id, `🚀 Broadcasting message to ${allUsers.length} users...`);
    
    for (const chatId of allUsers) {
      try {
        await bot.sendMessage(chatId, `📢 **Update from Admin:**\n\n${actualMessage}`, { parse_mode: 'Markdown' });
        sentCount++;
      } catch (err) { /* Ignore users who blocked the bot */ }
    }
    bot.sendMessage(msg.chat.id, `✅ Broadcast complete! Delivered to ${sentCount} users.`);
  });
}

const PORT = Number(process.env.PORT) || 4000;
initDatabase().then(() => { server.listen(PORT, '0.0.0.0', () => console.log('Server running on port ' + PORT)); });