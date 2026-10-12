// server/src/server.ts
import http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { BingoRoom } from './engine/BingoRoom';
import { db } from './store';

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use(express.json());

export const primaryRoom = new BingoRoom('room_1');

// --- GAME SETTINGS ---
app.get('/api/admin/config', (_req: Request, res: Response) => {
  res.json({
    lobbyDuration: primaryRoom.lobbyDuration,
    cardPrice: primaryRoom.cardPrice,
    status: primaryRoom.status,
    remainingTime: primaryRoom.remainingTime,
  });
});

app.post('/api/admin/config', (req: Request, res: Response) => {
  const { lobbyDuration, cardPrice } = req.body;
  primaryRoom.updateConfig({
    lobbyDuration: lobbyDuration !== undefined ? Number(lobbyDuration) : undefined,
    cardPrice: cardPrice !== undefined ? Number(cardPrice) : undefined,
  });
  res.json({
    success: true,
    lobbyDuration: primaryRoom.lobbyDuration,
    cardPrice: primaryRoom.cardPrice,
  });
});

// --- ADMIN STATS & PLAYERS ---
app.get('/api/admin/stats', (_req: Request, res: Response) => {
  res.json({
    activePlayers: primaryRoom.connectedClients.size,
    totalPool: primaryRoom.totalPool,
    currentRound: primaryRoom.status,
    remainingTime: primaryRoom.remainingTime,
    cardPrice: primaryRoom.cardPrice,
  });
});

app.get('/api/admin/players', (_req: Request, res: Response) => {
  const playersList = Array.from(primaryRoom.connectedClients.values()).map((p) => ({
    id: p.userId,
    username: p.username,
    balance: db.getBalance(p.userId),
    cards: p.selectedCards.length,
    status: 'Online',
  }));
  res.json({ players: playersList });
});

// --- PAYMENT METHODS CRUD ---
app.get('/api/payment-methods', (_req: Request, res: Response) => {
  res.json({ accounts: db.getPaymentAccounts() });
});

app.post('/api/admin/payment-methods', (req: Request, res: Response) => {
  const { type, provider, accountNumber, accountName, instructions } = req.body;
  const accounts = db.getPaymentAccounts();
  const newAccount = {
    id: Date.now().toString(),
    type: type || 'DEPOSIT',
    provider: provider || 'Telebirr',
    accountNumber: accountNumber || '',
    accountName: accountName || '',
    instructions: instructions || '',
    isActive: true,
  };
  accounts.push(newAccount);
  db.savePaymentAccounts(accounts);
  res.status(201).json({ success: true, account: newAccount });
});

app.put('/api/admin/payment-methods/:id', (req: Request, res: Response) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const { type, provider, accountNumber, accountName, instructions } = req.body;
  const accounts = db.getPaymentAccounts();
  const idx = accounts.findIndex((a) => a.id === id);

  if (idx === -1) {
    return res.status(404).json({ error: 'Account not found' });
  }

  accounts[idx] = {
    ...accounts[idx],
    type: type || accounts[idx].type,
    provider: provider || accounts[idx].provider,
    accountNumber: accountNumber !== undefined ? accountNumber : accounts[idx].accountNumber,
    accountName: accountName !== undefined ? accountName : accounts[idx].accountName,
    instructions: instructions !== undefined ? instructions : accounts[idx].instructions,
  };

  db.savePaymentAccounts(accounts);
  res.json({ success: true, account: accounts[idx] });
});

app.delete('/api/admin/payment-methods/:id', (req: Request, res: Response) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const accounts = db.getPaymentAccounts().filter((a) => a.id !== id);
  db.savePaymentAccounts(accounts);
  res.json({ success: true });
});

// --- TRANSACTIONS ---
app.get('/api/admin/transactions/pending', (_req: Request, res: Response) => {
  const txs = db.getTransactions().filter((t) => t.status === 'PENDING');
  res.json({ transactions: txs });
});

app.post('/api/wallet/deposit', (req: Request, res: Response) => {
  const { userId, username, amount, paymentMethod, transactionRef } = req.body;
  const cleanUsername = username && username.trim() !== '' ? username : `Player_${userId}`;
  const tx = {
    id: Date.now().toString(),
    userId: Number(userId),
    username: cleanUsername,
    type: 'DEPOSIT' as const,
    amount: Number(amount),
    paymentMethod: paymentMethod || 'Telebirr',
    transactionRef: transactionRef || '',
    status: 'PENDING' as const,
    createdAt: new Date().toISOString(),
  };
  db.addTransaction(tx);
  res.json({ success: true, transaction: tx });
});

app.post('/api/wallet/withdraw', (req: Request, res: Response) => {
  const { userId, username, amount, paymentMethod, accountDetails } = req.body;
  const cleanUsername = username && username.trim() !== '' ? username : `Player_${userId}`;
  const tx = {
    id: Date.now().toString(),
    userId: Number(userId),
    username: cleanUsername,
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

    const player = primaryRoom.connectedClients.get(tx.userId);
    if (player) {
      player.balance = updated;
      if (player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(JSON.stringify({ type: 'BALANCE_UPDATED', data: { balance: updated } }));
      }
    }
    primaryRoom.broadcastPlayerList();
  }

  res.json({ success: true, transaction: tx });
});

app.post('/api/admin/room/reset', (_req: Request, res: Response) => {
  primaryRoom.resetToLobby();
  res.json({ success: true });
});

// --- WEBSOCKET WITH HEARTBEAT (PREVENTS FROZEN TIMERS) ---
const wss = new WebSocketServer({ server });

wss.on('connection', (ws: WebSocket) => {
  let authenticatedUserId: number | null = null;
  (ws as any).isAlive = true;

  ws.on('pong', () => {
    (ws as any).isAlive = true;
  });

  ws.on('message', (msg: string) => {
    try {
      const parsed = JSON.parse(msg.toString());
      const { type, data } = parsed;

      if (type === 'PING') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'PONG' }));
        }
        return;
      }

      if (type === 'AUTH') {
        const userId = Number(data?.userId || data?.id);
        const username =
          data?.username ||
          data?.first_name ||
          data?.user?.username ||
          data?.user?.first_name ||
          `Player_${userId}`;

        authenticatedUserId = userId;
        primaryRoom.handlePlayerJoin(userId, username, ws);
      }

      if (type === 'SELECT_CARD' && authenticatedUserId) {
        const cardId = Number(data?.cardId);
        const result = primaryRoom.handleSelectCard(authenticatedUserId, cardId);
        if (!result.success) {
          ws.send(JSON.stringify({ type: 'ERROR', data: { message: result.error } }));
        }
      }
    } catch (err) {
      console.error('Socket message parse error:', err);
    }
  });

  ws.on('close', () => {
    if (authenticatedUserId) {
      primaryRoom.removePlayer(authenticatedUserId);
    }
  });
});

// Heartbeat ping every 15s to keep connections alive on Render & Telegram
setInterval(() => {
  wss.clients.forEach((ws) => {
    if ((ws as any).isAlive === false) return ws.terminate();
    (ws as any).isAlive = false;
    ws.ping();
  });
}, 15000);

const PORT = Number(process.env.PORT) || 4000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Bingo Server running on port ${PORT}`);
});