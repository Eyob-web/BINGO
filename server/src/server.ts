// server/src/server.ts
import http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { BingoRoom } from './engine/BingoRoom';
import adminRouter from './routes/adminRoutes';
import apiRouter from './routes/apiRoutes';

const app = express();
const port = process.env.PORT || 4000;

app.use(cors({ origin: '*' }));
app.use(express.json());

// Mount API and Admin routes
app.use('/api', apiRouter);
app.use('/api/admin', adminRouter);

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const server = http.createServer(app);

// Authoritative Bingo Room instance
export const primaryRoom = new BingoRoom('room_1');

// WebSocket server setup
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
  try {
    const host = req.headers.host || 'localhost';
    const parsedUrl = new URL(req.url || '', `http://${host}`);
    const token = parsedUrl.searchParams.get('token') || '';

    let userId = 0;
    let username = 'guest';

    // Parse token identity (supports Telegram WebApp base64 or dev fallback)
    if (token.startsWith('dev_token_')) {
      const parsed = parseInt(token.replace('dev_token_', ''), 10);
      userId = !isNaN(parsed) && parsed > 0 ? parsed : Math.floor(1000 + Math.random() * 9000);
      username = `player_${userId}`;
    } else if (token) {
      try {
        const decoded = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));
        userId = decoded.id;
        username = decoded.username || `user_${userId}`;
      } catch {
        userId = Math.floor(1000 + Math.random() * 9000);
        username = `user_${userId}`;
      }
    } else {
      userId = Math.floor(1000 + Math.random() * 9000);
      username = `user_${userId}`;
    }

    console.log(`🔌 Player joined room: @${username} (ID: ${userId})`);

    // Attach player to authoritative room (sends ROOM_SNAPSHOT immediately)
    primaryRoom.handlePlayerJoin(userId, username, ws);

    // Listen to client messages
    ws.on('message', (rawMsg: string) => {
      try {
        const msg = JSON.parse(rawMsg.toString());

        if (msg.type === 'SELECT_CARD' && typeof msg.cardId === 'number') {
          primaryRoom.handleSelectCard(userId, msg.cardId);
        } else if (msg.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG' }));
        }
      } catch (err) {
        console.error('Error handling message from user', userId, err);
      }
    });

    ws.on('close', () => {
      console.log(`❌ Player socket disconnected: @${username} (ID: ${userId})`);
    });

    ws.on('error', (err) => {
      console.error(`Socket error for user ${userId}:`, err);
    });
  } catch (error) {
    console.error('Handshake error:', error);
  }
});

server.listen(port, () => {
  console.log(`🚀 Hagere Bingo Server running on http://0.0.0.0:${port}`);
  console.log(`⚡ WebSocket endpoint ready at ws://0.0.0.0:${port}/ws`);
});

// Payment Methods Store (Admin can add/edit, players fetch this)
export interface PaymentAccount {
  id: string;
  type: 'DEPOSIT' | 'WITHDRAW';
  provider: string; // e.g. Telebirr, CBE, CBE Birr, BOA
  accountNumber: string;
  accountName: string;
  instructions?: string;
  isActive: boolean;
}

export let paymentAccounts: PaymentAccount[] = [
  {
    id: '1',
    type: 'DEPOSIT',
    provider: 'Telebirr',
    accountNumber: '0911000000',
    accountName: 'Gojjo Entertainment',
    instructions: 'Send money and copy the transaction ID into the app',
    isActive: true,
  },
  {
    id: '2',
    type: 'DEPOSIT',
    provider: 'Commercial Bank of Ethiopia (CBE)',
    accountNumber: '1000123456789',
    accountName: 'Gojjo Entertainment',
    instructions: 'Transfer and enter your CBE reference number',
    isActive: true,
  },
];

// 1. Live Stats: Reads directly from active WebSocket room
app.get('/api/admin/stats', (req, res) => {
  const activeCount = primaryRoom.connectedClients.size;
  res.json({
    activePlayers: activeCount,
    totalPool: primaryRoom.totalPool,
    currentRound: primaryRoom.status,
    totalDepositsToday: 0,
    totalWithdrawalsToday: 0,
  });
});

// 2. Fetch Payment Methods (used by both Admin and Client-Player)
app.get('/api/payment-methods', (req, res) => {
  res.json({ accounts: paymentAccounts });
});

// 3. Admin: Add New Payment Method / Account
app.post('/api/admin/payment-methods', (req, res) => {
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

// 4. Admin: Toggle or Delete Payment Method
app.delete('/api/admin/payment-methods/:id', (req, res) => {
  const { id } = req.params;
  paymentAccounts = paymentAccounts.filter((a) => a.id !== id);
  res.json({ success: true });
});