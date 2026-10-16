import http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { BingoRoom } from './engine/BingoRoom';
import { db, initDatabase } from './store';

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use(express.json({ limit: '10mb' }));

export const primaryRoom = new BingoRoom('room_1');

app.get('/api/admin/config', (_req, res) => {
  const settings = db.getSettings();
  res.json({ lobbyDuration: settings.lobbyDuration, cardPrice: settings.cardPrice, minCardsToStart: settings.minCardsToStart, systemPercentage: settings.systemPercentage, ballCalloutSpeed: settings.ballCalloutSpeed });
});

app.post('/api/admin/config', (req, res) => {
  primaryRoom.updateConfig(Number(req.body.lobbyDuration), Number(req.body.cardPrice), Number(req.body.minCardsToStart), Number(req.body.systemPercentage), Number(req.body.ballCalloutSpeed));
  res.json({ success: true });
});

app.get('/api/admin/stats', (_req, res) => {
  res.json({ activePlayers: primaryRoom.connectedClients.size, totalPool: primaryRoom.totalPool, currentRound: primaryRoom.status, remainingTime: primaryRoom.remainingTime, cardPrice: primaryRoom.cardPrice, ...db.getStats() });
});

app.get('/api/admin/players', (_req, res) => {
  const playersList = Array.from(primaryRoom.connectedClients.values()).map(p => ({ id: p.userId, username: p.username, balance: db.getBalance(p.userId), cards: db.getActiveCards(p.userId).length }));
  res.json({ players: playersList });
});

app.get('/api/payment-methods', (_req, res) => res.json({ accounts: db.getPaymentAccounts() }));

app.post('/api/admin/payment-methods', (req, res) => {
  const accounts = db.getPaymentAccounts();
  const newAccount = { id: Date.now().toString(), type: req.body.type || 'DEPOSIT', provider: req.body.provider, accountNumber: req.body.accountNumber, accountName: req.body.accountName, instructions: req.body.instructions, isActive: true };
  accounts.push(newAccount);
  db.savePaymentAccounts(accounts);
  res.json({ success: true, account: newAccount });
});

app.put('/api/admin/payment-methods/:id', (req, res) => {
  const id = String(req.params.id);
  const accounts = db.getPaymentAccounts();
  const index = accounts.findIndex(a => String(a.id) === id);
  if (index > -1) {
    accounts[index] = { ...accounts[index], ...req.body };
    db.savePaymentAccounts(accounts);
    res.json({ success: true });
  } else res.status(404).json({ error: 'Not found' });
});

app.delete('/api/admin/payment-methods/:id', (req, res) => {
  const id = String(req.params.id);
  db.savePaymentAccounts(db.getPaymentAccounts().filter(a => String(a.id) !== id));
  res.json({ success: true });
});

app.get('/api/admin/transactions/pending', (_req, res) => res.json({ transactions: db.getTransactions().filter(t => t.status === 'PENDING') }));
app.get('/api/admin/transactions/history', (_req, res) => res.json({ transactions: db.getTransactions().filter(t => t.status !== 'PENDING') }));

app.post('/api/wallet/deposit', (req, res) => {
  const tx = { id: Date.now().toString(), userId: String(req.body.userId), username: req.body.username || 'Player', type: 'DEPOSIT' as const, amount: Number(req.body.amount), paymentMethod: req.body.paymentMethod, transactionRef: req.body.transactionRef || '', screenshot: req.body.screenshot || null, status: 'PENDING' as const, createdAt: new Date().toISOString() };
  db.addTransaction(tx);
  res.json({ success: true });
});

app.post('/api/wallet/withdraw', (req, res) => {
  const tx = { id: Date.now().toString(), userId: String(req.body.userId), username: req.body.username || 'Player', type: 'WITHDRAW' as const, amount: Number(req.body.amount), paymentMethod: req.body.paymentMethod, accountDetails: req.body.accountDetails || '', status: 'PENDING' as const, createdAt: new Date().toISOString() };
  db.addTransaction(tx);
  res.json({ success: true });
});

app.post('/api/admin/transactions/:id/:action', (req, res) => {
  const id = String(req.params.id);
  const targetStatus = String(req.params.action) === 'approve' ? 'APPROVED' : 'REJECTED';
  const tx = db.updateTransactionStatus(id, targetStatus);
  if (tx && targetStatus === 'APPROVED') {
    const cur = db.getBalance(tx.userId);
    const updated = tx.type === 'DEPOSIT' ? cur + tx.amount : Math.max(0, cur - tx.amount);
    db.setBalance(tx.userId, updated);
    const player = primaryRoom.connectedClients.get(String(tx.userId));
    if (player && player.ws.readyState === WebSocket.OPEN) player.ws.send(JSON.stringify({ type: 'BALANCE_UPDATED', data: { balance: updated } }));
  }
  res.json({ success: true });
});

app.post('/api/admin/room/reset', (_req, res) => {
  primaryRoom.resetToLobby(true);
  res.json({ success: true });
});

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
        primaryRoom.handlePlayerJoin(authUserId, data?.username || data?.first_name || `Player`, ws);
      }
      if (type === 'SELECT_CARD' && authUserId) {
        const result = primaryRoom.handleSelectCard(authUserId, Number(data?.cardId));
        if (!result.success && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ERROR', data: { message: result.error } }));
      }
      if (type === 'CLAIM_BINGO' && authUserId) {
        // Collects winning card IDs sent by the client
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

const PORT = Number(process.env.PORT) || 4000;
initDatabase().then(() => {
  server.listen(PORT, '0.0.0.0', () => console.log('Server running on port ' + PORT));
});