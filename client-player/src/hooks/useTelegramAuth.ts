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
  const [user, setUser] = useState<{ id: number; username?: string } | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const tg = (window as any).Telegram?.WebApp;
      if (tg?.initDataUnsafe?.user) {
        const tgUser = tg.initDataUnsafe.user;
        setUser({
          id: tgUser.id,
          username: tgUser.username || tgUser.first_name || `Player_${tgUser.id}`,
        });
        setToken(tg.initData || JSON.stringify({ userId: tgUser.id }));
      } else {
        // Fallback for desktop / standard browser testing
        const fallbackId = 100001;
        setUser({ id: fallbackId, username: 'Player_Demo' });
        setToken(JSON.stringify({ userId: fallbackId }));
      }
    } catch (err) {
      console.error('Telegram auth parse error:', err);
      setUser({ id: 100001, username: 'Player_Fallback' });
      setToken('100001');
    } finally {
      setLoading(false);
    }
  }, []);

  return { user, token, loading };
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
