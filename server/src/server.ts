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