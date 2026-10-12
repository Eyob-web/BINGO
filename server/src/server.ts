// server/src/server.ts
import http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { BingoRoom } from './engine/BingoRoom';

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'] }));
app.use(express.json());

export const primaryRoom = new BingoRoom('room_1');

export interface PaymentAccount {
  id: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  provider: string;
  accountNumber: string;
  accountName: string;
  instructions?: string;
  isActive: boolean;
}

export interface TransactionRecord {
  id: string;
  userId: number;
  username: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  amount: number;
  paymentMethod: string;
  transactionRef?: string;
  accountDetails?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

export let paymentAccounts: PaymentAccount[] = [
  {
    id: '1',
    type: 'DEPOSIT',
    provider: 'Telebirr',
    accountNumber: '0911000000',
    accountName: 'Gojjo Entertainment',
    instructions: 'Send money and paste reference receipt ID.',
    isActive: true,
  },
  {
    id: '2',
    type: 'DEPOSIT',
    provider: 'CBE Birr / CBE Account',
    accountNumber: '1000123456789',
    accountName: 'Gojjo Entertainment',
    instructions: 'Send via mobile banking and paste transfer ref.',
    isActive: true,
  },
  {
    id: '3',
    type: 'WITHDRAW',
    provider: 'Telebirr',
    accountNumber: 'Cashier Phone',
    accountName: 'Gojjo Payout',
    instructions: 'Enter your 10-digit Telebirr registered phone number.',
    isActive: true,
  },
];

export let pendingTransactions: TransactionRecord[] = [];
export const userBalances: Map<number, number> = new Map();

// --- GAME SETTINGS CONFIGURATION ---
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

// --- ADMIN STATS & USERS ---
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
    balance: userBalances.get(p.userId) ?? p.balance ?? 0,
    cards: p.selectedCards.length,
    status: 'Online',
  }));
  res.json({ players: playersList });
});

// --- PAYMENT METHODS CRUD (GET, POST, PUT, DELETE) ---
app.get('/api/payment-methods', (_req: Request, res: Response) => {
  res.json({ accounts: paymentAccounts });
});

app.post('/api/admin/payment-methods', (req: Request, res: Response) => {
  const { type, provider, accountNumber, accountName, instructions } = req.body;
  const newAccount: PaymentAccount = {
    id: Date.now().toString(),
    type: type || 'DEPOSIT',
    provider: provider || 'Telebirr',
    accountNumber: accountNumber || '',
    accountName: accountName || '',
    instructions: instructions || '',
    isActive: true,
  };
  paymentAccounts.push(newAccount);
  res.status(201).json({ success: true, account: newAccount });
});

app.put('/api/admin/payment-methods/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const { type, provider, accountNumber, accountName, instructions } = req.body;

  const idx = paymentAccounts.findIndex((a) => a.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Payment method not found' });
  }

  paymentAccounts[idx] = {
    ...paymentAccounts[idx],
    type: type || paymentAccounts[idx].type,
    provider: provider || paymentAccounts[idx].provider,
    accountNumber: accountNumber !== undefined ? accountNumber : paymentAccounts[idx].accountNumber,
    accountName: accountName !== undefined ? accountName : paymentAccounts[idx].accountName,
    instructions: instructions !== undefined ? instructions : paymentAccounts[idx].instructions,
  };

  res.json({ success: true, account: paymentAccounts[idx] });
});

app.delete('/api/admin/payment-methods/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  paymentAccounts = paymentAccounts.filter((a) => a.id !== id);
  res.json({ success: true });
});

// --- WALLET / TRANSACTION ROUTES ---
app.get('/api/admin/transactions/pending', (_req: Request, res: Response) => {
  res.json({ transactions: pendingTransactions.filter((t) => t.status === 'PENDING') });
});

app.post('/api/wallet/deposit', (req: Request, res: Response) => {
  const { userId, username, amount, paymentMethod, transactionRef } = req.body;
  const cleanUsername = username && username.trim() !== '' ? username : `Player_${userId}`;
  const tx: TransactionRecord = {
    id: Date.now().toString(),
    userId: Number(userId),
    username: cleanUsername,
    type: 'DEPOSIT',
    amount: Number(amount),
    paymentMethod: paymentMethod || 'Telebirr',
    transactionRef: transactionRef || '',
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  };
  pendingTransactions.unshift(tx);
  res.json({ success: true, transaction: tx });
});

app.post('/api/wallet/withdraw', (req: Request, res: Response) => {
  const { userId, username, amount, paymentMethod, accountDetails } = req.body;
  const cleanUsername = username && username.trim() !== '' ? username : `Player_${userId}`;
  const tx: TransactionRecord = {
    id: Date.now().toString(),
    userId: Number(userId),
    username: cleanUsername,
    type: 'WITHDRAW',
    amount: Number(amount),
    paymentMethod: paymentMethod || 'Telebirr',
    accountDetails: accountDetails || '',
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  };
  pendingTransactions.unshift(tx);
  res.json({ success: true, transaction: tx });
});

app.post('/api/admin/transactions/:id/:action', (req: Request, res: Response) => {
  const { id, action } = req.params;
  const tx = pendingTransactions.find((t) => t.id === id);
  if (!tx) return res.status(404).json({ error: 'Transaction not found' });

  if (action === 'approve') {
    tx.status = 'APPROVED';
    const currentBal = userBalances.get(tx.userId) ?? 0;
    const newBal = tx.type === 'DEPOSIT' ? currentBal + tx.amount : Math.max(0, currentBal - tx.amount);
    userBalances.set(tx.userId, newBal);

    const player = primaryRoom.connectedClients.get(tx.userId);
    if (player) {
      player.balance = newBal;
      if (player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(JSON.stringify({ type: 'BALANCE_UPDATED', data: { balance: newBal } }));
      }
    }
  } else {
    tx.status = 'REJECTED';
  }

  res.json({ success: true, transaction: tx });
});

app.post('/api/admin/room/reset', (_req: Request, res: Response) => {
  primaryRoom.resetToLobby();
  res.json({ success: true });
});

// --- WEBSOCKET HANDLING ---
const wss = new WebSocketServer({ server });

wss.on('connection', (ws: WebSocket) => {
  let authenticatedUserId: number | null = null;

  ws.on('message', (msg: string) => {
    try {
      const parsed = JSON.parse(msg.toString());
      const { type, data } = parsed;

      if (type === 'AUTH') {
        const userId = Number(data?.userId || data?.id || Math.floor(1000 + Math.random() * 9000));
        const username =
          data?.username ||
          data?.user?.username ||
          data?.first_name ||
          data?.user?.first_name ||
          `Player_${userId}`;

        authenticatedUserId = userId;
        const balance = userBalances.get(userId) ?? 0;
        primaryRoom.handlePlayerJoin(userId, username, ws, balance);
      }

      if (type === 'SELECT_CARD' && authenticatedUserId) {
        const cardId = Number(data?.cardId);
        const result = primaryRoom.handleSelectCard(authenticatedUserId, cardId);
        if (!result.success) {
          ws.send(JSON.stringify({ type: 'ERROR', data: { message: result.error } }));
        }
      }
    } catch (err) {
      console.error('WebSocket parse error:', err);
    }
  });

  ws.on('close', () => {
    if (authenticatedUserId) {
      primaryRoom.removePlayer(authenticatedUserId);
    }
  });
});

const PORT = Number(process.env.PORT) || 4000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on 0.0.0.0:${PORT}`);
});