// client-player/src/services/socket.ts

type MessageHandler = (data: any) => void;

class WebSocketManager {
  private ws: WebSocket | null = null;
  private handlers: Map<string, MessageHandler[]> = new Map();
  private token: string = '';
  private reconnectTimer: any = null;

  public connect(token: string) {
    this.token = token;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    // Determine host: if in dev on localhost:5173, point directly to ws://localhost:4000
    const host = window.location.hostname || 'localhost';
    const isHttps = window.location.protocol === 'https:';
    const protocol = isHttps ? 'wss:' : 'ws:';
    
    // In production uses VITE_WS_URL, in local dev points to port 4000
    const wsUrl = import.meta.env.VITE_WS_URL || `${protocol}//${host}:4000/ws?token=${encodeURIComponent(token)}`;

    console.log('🔌 Connecting WebSocket to:', wsUrl);
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      console.log('✅ WebSocket Connected Successfully!');
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const callbacks = this.handlers.get(data.type) || [];
        callbacks.forEach((cb) => cb(data));
      } catch (err) {
        console.error('Error parsing WS message:', err);
      }
    };

    this.ws.onclose = () => {
      console.warn('⚠️ WebSocket Disconnected. Retrying in 2 seconds...');
      this.ws = null;
      if (!this.reconnectTimer) {
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          this.connect(this.token);
        }, 2000);
      }
    };

    this.ws.onerror = (err) => {
      console.error('❌ WebSocket error occurred:', err);
    };
  }

  public on(type: string, handler: MessageHandler) {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, []);
    }
    this.handlers.get(type)!.push(handler);
  }

  public off(type: string, handler: MessageHandler) {
    const list = this.handlers.get(type);
    if (!list) return;
    this.handlers.set(type, list.filter((cb) => cb !== handler));
  }

  public send(type: string, payload: object = {}) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, ...payload }));
    } else {
      console.warn('Cannot send action, socket is closed:', type);
    }
  }
}

export const wsManager = new WebSocketManager();