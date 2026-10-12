// client-player/src/hooks/useTelegramAuth.ts
import { useState, useEffect } from 'react';

export interface TelegramUser {
  id: number;
  username: string;
  first_name: string;
}

export function useTelegramAuth() {
  const [user, setUser] = useState<TelegramUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    try {
      const tg = typeof window !== 'undefined' ? (window as any).Telegram?.WebApp : null;

      if (tg) {
        tg.ready();
        tg.expand();
      }

      // 1. Priority: Extract from real Telegram WebApp session
      if (tg?.initDataUnsafe?.user) {
        const u = tg.initDataUnsafe.user;
        const displayName = u.username
          ? `@${u.username}`
          : u.first_name
          ? `${u.first_name}${u.last_name ? ' ' + u.last_name : ''}`
          : `Player_${u.id}`;

        const mapped: TelegramUser = {
          id: u.id,
          username: displayName,
          first_name: u.first_name || displayName,
        };

        if (!cancelled) {
          setUser(mapped);
          setToken(tg.initData || String(u.id));
        }
      } else {
        // 2. Fallback: Browser dev environment
        const saved = localStorage.getItem('bingo_tg_user');
        if (saved) {
          if (!cancelled) {
            setUser(JSON.parse(saved));
            setToken('browser_dev_token');
          }
        } else {
          const rand = Math.floor(1000 + Math.random() * 9000);
          const devUser: TelegramUser = {
            id: rand,
            username: `DemoUser_${rand}`,
            first_name: `Demo ${rand}`,
          };
          localStorage.setItem('bingo_tg_user', JSON.stringify(devUser));
          if (!cancelled) {
            setUser(devUser);
            setToken('browser_dev_token');
          }
        }
      }
    } catch (e) {
      console.error('Telegram auth extraction error:', e);
      const fallback: TelegramUser = {
        id: 99999,
        username: 'Guest_99999',
        first_name: 'Guest',
      };
      if (!cancelled) {
        setUser(fallback);
        setToken('fallback_token');
      }
    } finally {
      if (!cancelled) setLoading(false);
    }

    return () => {
      cancelled = true;
    };
  }, []);

  return { user, token, loading };
}