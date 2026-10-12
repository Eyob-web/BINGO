// server/src/server.ts
import http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { BingoRoom } from './engine/BingoRoom';

const app = express();
const server = http.createServer(app);

// 1. CORS: Allow all Vercel origins and localhost
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// 2. Room Engine Setup
export const primaryRoom = new BingoRoom('room_1');

// 3. Payment Accounts Store (configured by Admin, read by Player)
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
    instructions: 'Transfer the amount and paste your transaction reference code.',
    isActive: true,
  },
  {
    id: '2',
    type: 'DEPOSIT',
    provider: 'Commercial Bank of Ethiopia (CBE)',
    accountNumber: '1000123456789',
    accountName: 'Gojjo Entertainment',
    instructions: 'Send via CBE Birr or Mobile Banking and provide receipt number.',
    isActive: true,
  },
  {
    id: '3',
    type: 'WITHDRAW',
    provider: 'Telebirr',
    accountNumber: '',
    accountName: '',
    instructions: 'Enter your registered Telebirr mobile number.',
    isActive: true,
  },
  {
    id: '4',
    type: 'WITHDRAW',
    provider: 'CBE Birr / CBE Account',
    accountNumber: '',
    accountName: '',
    instructions: 'Enter your 13-digit CBE account number and full name.',
    isActive: true,
  }
];

export let pendingTransactions: TransactionRecord[] = [];
export const userBalances: Map<number, number> = new Map();

// 4. API Endpoints

// Health Check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Admin Stats: Connects directly to the live WebSocket client count
app.get('/api/admin/stats', (_req: Request, res: Response) => {
  res.json({
    activePlayers: primaryRoom.connectedClients.size,
    totalPool: primaryRoom.totalPool,
    currentRound: primaryRoom.status,
    totalDepositsToday: 0,
    totalWithdrawalsToday: 0,
  });
});

// Admin Players List
app.get('/api/admin/players', (_req: Request, res: Response) => {
  const playersList = Array.from(primaryRoom.connectedClients.values()).map((p) => ({
    id: p.userId,
    username: p.username,
    balance: userBalances.get(p.userId) ?? 0,
    status: 'Online',
  }));
  res.json({ players: playersList });
});

// Payment Methods: Used by both Admin and Client-Player
app.get('/api/payment-methods', (_req: Request, res: Response) => {
  res.json({ accounts: paymentAccounts });
});

app.post('/api/admin/payment-methods', (req: Request, res: Response) => {
  const { type, provider, accountNumber, accountName, instructions } = req.body;
  if (!provider || !accountNumber) {
    return res.status(400).json({ error: 'Provider and Account Number are required' });
  }

  const newAccount: PaymentAccount = {
    id: Date.now().toString(),
    type: type || 'DEPOSIT',
    provider,
    accountNumber,
    accountName: accountName || '',
    instructions: instructions || '',
    isActive: true,
  };

  paymentAccounts.push(newAccount);
  res.status(201).json({ success: true, account: newAccount });
});

app.delete('/api/admin/payment-methods/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  paymentAccounts = paymentAccounts.filter((a) => a.id !== id);
  res.json({ success: true });
});

// Admin: Reset Room
app.post('/api/admin/room/reset', (_req: Request, res: Response) => {
  primaryRoom.resetToLobby();
  res.json({ success: true });
});

// Transactions: Pending list
app.get('/api/admin/transactions/pending', (_req: Request, res: Response) => {
  res.json({
    transactions: pendingTransactions.filter((t) => t.status === 'PENDING'),
  });
});

// Player Submits Deposit Claim
app.post('/api/wallet/deposit', (req: Request, res: Response) => {
  const { userId, username, amount, paymentMethod, transactionRef } = req.body;
  if (!userId || !amount) {
    return res.status(400).json({ error: 'Missing userId or amount' });
  }

  const tx: TransactionRecord = {
    id: Date.now().toString(),
    userId: Number(userId),
    username: username || `User_${userId}`,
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

// Player Requests Withdrawal
app.post('/api/wallet/withdraw', (req: Request, res: Response) => {
  const { userId, username, amount, paymentMethod, accountDetails } = req.body;
  const currentBal = userBalances.get(Number(userId)) ?? 0;

  if (currentBal < Number(amount)) {
    return res.status(400).json({ error: 'Insufficient wallet balance' });
  }

  const tx: TransactionRecord = {
    id: Date.now().toString(),
    userId: Number(userId),
    username: username || `User_${userId}`,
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

// Admin Approves or Rejects Transaction
app.post('/api/admin/transactions/:id/:action', (req: Request, res: Response) => {
  const { id, action } = req.params;
  const tx = pendingTransactions.find((t) => t.id === id);

  if (!tx) {
    return res.status(404).json({ error: 'Transaction not found' });
  }

  if (action === 'approve') {
    tx.status = 'APPROVED';
    const currentBal = userBalances.get(tx.userId) ?? 0;
    if (tx.type === 'DEPOSIT') {
      userBalances.set(tx.userId, currentBal + tx.amount);
    } else {
      userBalances.set(tx.userId, Math.max(0, currentBal - tx.amount));
    }

    const player = primaryRoom.connectedClients.get(tx.userId);
    if (player && player.ws.readyState === WebSocket.OPEN) {
      player.balance = userBalances.get(tx.userId);
      player.ws.send(
        JSON.stringify({
          type: 'BALANCE_UPDATED',
          data: { balance: player.balance },
        })
      );
    }
  } else {
    tx.status = 'REJECTED';
  }

  res.json({ success: true, transaction: tx });
});

// User Wallet Balance Check
app.get('/api/wallet/balance', (req: Request, res: Response) => {
  const userId = Number(req.query.userId);
  const balance = userBalances.get(userId) ?? 0;
  res.json({ balance });
});

// 5. WebSocket Server Setup
const wss = new WebSocketServer({ server });

wss.on('connection', (ws: WebSocket, req) => {
  let authenticatedUserId: number | null = null;

  ws.on('message', (message: string) => {
    try {
      const parsed = JSON.parse(message.toString());

      if (parsed.type === 'AUTH') {
        const userId = Number(parsed.data?.userId || parsed.data?.id || Math.floor(Math.random() * 89999 + 10000));
        const username = parsed.data?.username || `User_${userId}`;
        authenticatedUserId = userId;

        const balance = userBalances.get(userId) ?? 0;
        primaryRoom.handlePlayerJoin(userId, username, ws, balance);
      }

      if (parsed.type === 'SELECT_CARD' && authenticatedUserId) {
        primaryRoom.handleSelectCard(authenticatedUserId, parsed.data.cardId);
      }
    } catch (err) {
      console.error('WebSocket message parsing error:', err);
    }
  });

  ws.on('close', () => {
    if (authenticatedUserId) {
      primaryRoom.removePlayer(authenticatedUserId);
    }
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});