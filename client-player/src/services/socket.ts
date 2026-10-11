// client-player/src/services/socket.ts

type MessageHandler = (data: any) => void;

class WebSocketManager {
  private socket: WebSocket | null = null;
  private listeners: Map<string, Set<MessageHandler>> = new Map();
  private reconnectTimer: any = null;
  private currentToken: string | null = null;

  private cleanUrl(rawUrl: string): string {
    // Strip markdown formatting if accidentally pasted
    let url = rawUrl.replace(/\[\vert{}\]|\(https?:\/\/[^\)]+\)/g, '').trim();
    if (!url.startsWith('ws://') && !url.startsWith('wss://')) {
      url = 'wss://hagere-bingo-server.onrender.com/ws';
    }
    return url;
  }

  public connect(token: string) {
    this.currentToken = token;

    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const rawEnv = import.meta.env.VITE_WS_URL || 'wss://hagere-bingo-server.onrender.com/ws';
    const baseUrl = this.cleanUrl(rawEnv);
    const finalUrl = `${baseUrl}?token=${encodeURIComponent(token)}`;

    console.log('🔌 Connecting WebSocket to:', baseUrl);

    try {
      this.socket = new WebSocket(finalUrl);

      this.socket.onopen = () => {
        console.log('✅ WebSocket Connected Successfully!');
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
      };

      this.socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          const handlers = this.listeners.get(payload.type);
          if (handlers) {
            handlers.forEach((h) => h(payload.data));
          }
        } catch (err) {
          console.error('Error parsing WebSocket message:', err);
        }
      };

      this.socket.onclose = () => {
        console.warn('⚠️ WebSocket disconnected. Reconnecting in 3s...');
        this.scheduleReconnect();
      };

      this.socket.onerror = (err) => {
        console.error('❌ WebSocket error:', err);
      };
    } catch (err) {
      console.error('Failed to initialize WebSocket:', err);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.currentToken) {
        this.connect(this.currentToken);
      }
    }, 3000);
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

export const wsManager = new WebSocketManager();