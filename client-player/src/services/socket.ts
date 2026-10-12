// client-player/src/services/socket.ts
export type MessageHandler = (data: any) => void;

class SocketManager {
  private socket: WebSocket | null = null;
  private listeners: Map<string, Set<MessageHandler>> = new Map();
  private reconnectTimeout: any = null;
  private token: string | null = null;

  private getSocketUrl(): string {
    const isLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    return isLocal
      ? 'ws://localhost:4000'
      : 'wss://hagere-bingo-server.onrender.com';
  }

  public connect(tokenOrUser: any) {
    this.token = typeof tokenOrUser === 'string' ? tokenOrUser : JSON.stringify(tokenOrUser);

    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const url = this.getSocketUrl();
    this.socket = new WebSocket(url);

    this.socket.onopen = () => {
      console.log('Connected to Bingo WebSocket server:', url);
      let authPayload: any = { userId: Math.floor(Math.random() * 89999 + 10000) };
      try {
        if (this.token) {
          authPayload = JSON.parse(this.token);
        }
      } catch {
        authPayload = { userId: this.token };
      }

      this.send('AUTH', authPayload);
    };

    this.socket.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        const { type, data } = parsed;
        const handlers = this.listeners.get(type);
        if (handlers) {
          handlers.forEach((handler) => handler(data));
        }
      } catch (err) {
        console.error('Socket message parse error:', err);
      }
    };

    this.socket.onclose = () => {
      console.warn('Socket closed. Reconnecting in 3s...');
      if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = setTimeout(() => {
        if (this.token) this.connect(this.token);
      }, 3000);
    };

    this.socket.onerror = (err) => {
      console.error('Socket connection error:', err);
      this.socket?.close();
    };
  }

  public send(type: string, data: any = {}) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type, data }));
    }
  }

  public on(type: string, handler: MessageHandler) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(handler);
  }

  public off(type: string, handler: MessageHandler) {
    const handlers = this.listeners.get(type);
    if (handlers) {
      handlers.delete(handler);
    }
  }
}

export const wsManager = new SocketManager();