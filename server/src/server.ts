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

// Admin Config
app.get('/api/admin/config', (_req: Request, res: Response) => {
  res.json({
    lobbyDuration: primaryRoom.lobbyDuration,
    cardPrice: primaryRoom.cardPrice,
    minCardsToStart: primaryRoom.minCardsToStart,
  });
});

app.post('/api/admin/config', (req: Request, res: Response) => {
  const { lobbyDuration, cardPrice, minCardsToStart } = req.body;
  primaryRoom.updateConfig(Number(lobbyDuration), Number(cardPrice), Number(minCardsToStart));
  res.json({ success: true });
});

// Admin Stats
app.get('/api/admin/stats', (_req, res) => {
  res.json({
    activePlayers: primaryRoom.connectedClients.size,
    totalPool: primaryRoom.totalPool,
    remainingTime: primaryRoom.remainingTime,
    cardPrice: primaryRoom.cardPrice,
  });
});

app.get('/api/admin/players', (_req, res) => {
  const players = Array.from(primaryRoom.connectedClients.values()).map(p => ({
    id: p.userId, username: p.username, balance: db.getBalance(p.userId), cards: p.selectedCards.length, status: 'Online'
  }));
  res.json({ players });
});

// Admin Force Reset
app.post('/api/admin/room/reset', (_req, res) => {
  primaryRoom.resetToLobby();
  res.json({ success: true });
});

// WebSocket Handling
const wss = new WebSocketServer({ server });

wss.on('connection', (ws: WebSocket) => {
  let authId: string | null = null;
  (ws as any).isAlive = true;

  ws.on('pong', () => { (ws as any).isAlive = true; });

  ws.on('message', (msg: string) => {
    try {
      const { type, data } = JSON.parse(msg.toString());

      if (type === 'PING') return ws.send(JSON.stringify({ type: 'PONG' }));

      if (type === 'AUTH') {
        authId = String(data?.userId || data?.id);
        const username = data?.username || data?.first_name || `Player_${authId}`;
        primaryRoom.handlePlayerJoin(authId, username, ws);
      }

      if (type === 'SELECT_CARD' && authId) {
        const result = primaryRoom.handleSelectCard(authId, Number(data?.cardId));
        if (!result.success) ws.send(JSON.stringify({ type: 'ERROR', data: { message: result.error } }));
      }
    } catch (err) { console.error(err); }
  });

  ws.on('close', () => {
    if (authId !== null) {
      // CRITICAL FIX: Only remove the player if THIS specific socket closed, 
      // preventing race conditions on rapid reconnects.
      const player = primaryRoom.connectedClients.get(authId);
      if (player && player.ws === ws) {
        primaryRoom.removePlayer(authId);
      }
    }
  });
});

setInterval(() => {
  wss.clients.forEach((ws) => {
    if ((ws as any).isAlive === false) return ws.terminate();
    (ws as any).isAlive = false;
    ws.ping();
  });
}, 10000);

const PORT = Number(process.env.PORT) || 4000;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));