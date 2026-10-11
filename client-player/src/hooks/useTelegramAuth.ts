import { useState, useEffect } from 'react';

export interface TelegramUser {
  id: number;
  username: string;
  first_name: string;
}

interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: { user?: TelegramUser };
}

interface TelegramWindow extends Window {
  Telegram?: { WebApp?: TelegramWebApp };
}

interface LoginResponse {
  success: boolean;
  token: string;
  user: {
    id: number;
    username: string | null;
    firstName: string;
  };
}

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function useTelegramAuth() {
  const [user, setUser] = useState<TelegramUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function authenticate() {
      const tg = (window as TelegramWindow).Telegram?.WebApp;
      if (tg?.initData && tg.initDataUnsafe?.user) {
        try {
          const response = await fetch(`${API_BASE_URL}/api/auth/telegram`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ initData: tg.initData }),
          });
          if (!response.ok) throw new Error('Telegram authentication failed');
          const session = (await response.json()) as LoginResponse;
          if (!cancelled) {
            setUser({
              id: session.user.id,
              username: session.user.username || `tg_user_${session.user.id}`,
              first_name: session.user.firstName,
            });
            setToken(session.token);
            setLoading(false);
          }
        } catch (error) {
          console.error('Telegram authentication failed:', error);
          if (!cancelled) setLoading(false);
        }
        return;
      }

      const savedUser = localStorage.getItem('bingo_dev_user');
      const savedToken = localStorage.getItem('bingo_dev_token');
      if (savedUser && savedToken) {
        if (!cancelled) {
          setUser(JSON.parse(savedUser) as TelegramUser);
          setToken(savedToken);
          setLoading(false);
        }
        return;
      }

      const randomId = Math.floor(1000 + Math.random() * 9000);
      const devUser: TelegramUser = {
        id: randomId,
        username: `player_${randomId}`,
        first_name: `Player ${randomId}`,
      };
      const devToken = `dev_token_${randomId}`;
      localStorage.setItem('bingo_dev_user', JSON.stringify(devUser));
      localStorage.setItem('bingo_dev_token', devToken);
      if (!cancelled) {
        setUser(devUser);
        setToken(devToken);
        setLoading(false);
      }
    }

    void authenticate();
    return () => {
      cancelled = true;
    };
  }, []);

  return { user, token, loading };
}
