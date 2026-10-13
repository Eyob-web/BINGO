import http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { BingoRoom } from './engine/BingoRoom';
import { db } from './store';

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use(express.json({ limit: '10mb' }));

export const primaryRoom = new BingoRoom('room_1');

app.get('/api/admin/config', (_req: Request, res: Response) => {
  res.json({
    lobbyDuration: primaryRoom.lobbyDuration,
    cardPrice: primaryRoom.cardPrice,
    minCardsToStart: primaryRoom.minCardsToStart,
    status: primaryRoom.status,
    remainingTime: primaryRoom.remainingTime,
  });
});

app.post('/api/admin/config', (req: Request, res: Response) => {
  const { lobbyDuration, cardPrice, minCardsToStart } = req.body;
  primaryRoom.updateConfig(Number(lobbyDuration), Number(cardPrice), Number(minCardsToStart));
  res.json({ success: true });
});

app.get('/api/admin/stats', (_req: Request, res: Response) => {
  const dbStats = db.getStats();
  res.json({
    activePlayers: primaryRoom.connectedClients.size,
    totalPool: primaryRoom.totalPool,
    currentRound: primaryRoom.status,
    remainingTime: primaryRoom.remainingTime,
    cardPrice: primaryRoom.cardPrice,
    ...dbStats
  });
});

app.get('/api/admin/players', (_req: Request, res: Response) => {
  const playersList = Array.from(primaryRoom.connectedClients.values()).map((p) => ({
    id: p.userId, username: p.username, balance: db.getBalance(p.userId), cards: db.getActiveCards(p.userId).length, status: 'Online',
  }));
  res.json({ players: playersList });
});

app.get('/api/payment-methods', (_req: Request, res: Response) => {
  res.json({ accounts: db.getPaymentAccounts() });
});

app.post('/api/admin/payment-methods', (req: Request, res: Response) => {
  const accounts = db.getPaymentAccounts();
  const newAccount = {
    id: Date.now().toString(),
    type: req.body.type || 'DEPOSIT',
    provider: req.body.provider || 'Telebirr',
    accountNumber: req.body.accountNumber || '',
    accountName: req.body.accountName || '',
    instructions: req.body.instructions || '',
    isActive: true,
  };
  accounts.push(newAccount);
  db.savePaymentAccounts(accounts);
  res.status(201).json({ success: true, account: newAccount });
});

app.delete('/api/admin/payment-methods/:id', (req: Request, res: Response) => {
  const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const accounts = db.getPaymentAccounts().filter((a: any) => String(a.id) !== id);
  db.savePaymentAccounts(accounts);
  res.json({ success: true });
});

app.get('/api/admin/transactions/pending', (_req: Request, res: Response) => {
  const txs = db.getTransactions().filter((t: any) => t.status === 'PENDING');
  res.json({ transactions: txs });
});

app.get('/api/admin/transactions/history', (_req: Request, res: Response) => {
  const txs = db.getTransactions().filter((t: any) => t.status !== 'PENDING');
  res.json({ transactions: txs });
});

app.post('/api/wallet/deposit', (req: Request, res: Response) => {
  const { userId, username, amount, paymentMethod, transactionRef, screenshot } = req.body;
  const tx = {
    id: Date.now().toString(),
    userId: String(userId),
    username: username || ('Player_' + userId),
    type: 'DEPOSIT' as const,
    amount: Number(amount),
    paymentMethod: paymentMethod || 'Telebirr',
    transactionRef: transactionRef || '',
    screenshot: screenshot || null,
    status: 'PENDING' as const,
    createdAt: new Date().toISOString(),
  };
  db.addTransaction(tx);
  res.json({ success: true, transaction: tx });
});

app.post('/api/wallet/withdraw', (req: Request, res: Response) => {
  const { userId, username, amount, paymentMethod, accountDetails } = req.body;
  const tx = {
    id: Date.now().toString(),
    userId: String(userId),
    username: username || ('Player_' + userId),
    type: 'WITHDRAW' as const,
    amount: Number(amount),
    paymentMethod: paymentMethod || 'Telebirr',
    accountDetails: accountDetails || '',
    status: 'PENDING' as const,
    createdAt: new Date().toISOString(),
  };
  db.addTransaction(tx);
  res.json({ success: true, transaction: tx });
});

app.post('/api/admin/transactions/:id/:action', (req: Request, res: Response) => {
  const id = String(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  const action = String(Array.isArray(req.params.action) ? req.params.action[0] : req.params.action);
  const targetStatus = action === 'approve' ? 'APPROVED' : 'REJECTED';
  
  const tx = db.updateTransactionStatus(id, targetStatus);
  if (!tx) return res.status(404).json({ error: 'Transaction not found' });

  if (targetStatus === 'APPROVED') {
    const cur = db.getBalance(tx.userId);
    const updated = tx.type === 'DEPOSIT' ? cur + tx.amount : Math.max(0, cur - tx.amount);
    db.setBalance(tx.userId, updated);

    const player = primaryRoom.connectedClients.get(String(tx.userId));
    if (player && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(JSON.stringify({ type: 'BALANCE_UPDATED', data: { balance: updated } }));
    }
    primaryRoom.broadcastPlayerList();
  }

  res.json({ success: true, transaction: tx });
});

app.post('/api/admin/room/reset', (_req: Request, res: Response) => {
  primaryRoom.resetToLobby(true);
  res.json({ success: true });
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws: WebSocket) => {
  let authenticatedUserId: string | null = null;
  (ws as any).isAlive = true;
  ws.on('pong', () => { (ws as any).isAlive = true; });

  ws.on('message', (msg: string) => {
    try {
      const { type, data } = JSON.parse(msg.toString());
      if (type === 'PING') return ws.send(JSON.stringify({ type: 'PONG' }));
      if (type === 'AUTH') {
        const userId = String(data?.userId || data?.id);
        authenticatedUserId = userId;
        primaryRoom.handlePlayerJoin(userId, data?.username || `Player_${userId}`, ws);
      }
      if (type === 'SELECT_CARD' && authenticatedUserId) {
        const result = primaryRoom.handleSelectCard(authenticatedUserId, Number(data?.cardId));
        if (!result.success && ws.readyState === WebSocket.OPEN) {
           ws.send(JSON.stringify({ type: 'ERROR', data: { message: result.error } }));
        }
      }
    } catch (err) { console.error(err); }
  });

  ws.on('close', () => {
    if (authenticatedUserId !== null) {
      const player = primaryRoom.connectedClients.get(authenticatedUserId);
      if (player && player.ws === ws) primaryRoom.removePlayer(authenticatedUserId);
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
server.listen(PORT, '0.0.0.0', () => console.log('Server running on port ' + PORT));