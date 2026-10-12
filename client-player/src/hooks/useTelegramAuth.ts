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
      const tg = typeof window !== 'undefined' ? (window as any).Telegram?.webApp : null;

      if (tg) {
        tg.ready();
        tg.expand();
      }

      if (tg?.initDataUnsafe?.user) {
        const tgUser = tg.initDataUnsafe.user;
        const mappedUser: TelegramUser = {
          id: tgUser.id,
          username: tgUser.username || ('player_' + tgUser.id),
          first_name: tgUser.first_name || tgUser.username || ('Player ' + tgUser.id),
        };
        const authToken = tg.initData || JSON.stringify({ userId: tgUser.id });

        if (!cancelled) {
          setUser(mappedUser);
          setToken(authToken);
        }
      } else {
        const savedUser = localStorage.getItem('bingo_dev_user');
        const savedToken = localStorage.getItem('bingo_dev_token');

        if (savedUser && savedToken) {
          if (!cancelled) {
            setUser(JSON.parse(savedUser) as TelegramUser);
            setToken(savedToken);
          }
        } else {
          const randomId = Math.floor(1000 + Math.random() * 9000);
          const devUser: TelegramUser = {
            id: randomId,
            username: 'player_' + randomId,
            first_name: 'Player ' + randomId,
          };
          const devToken = 'dev_token_' + randomId;

          localStorage.setItem('bingo_dev_user', JSON.stringify(devUser));
          localStorage.setItem('bingo_dev_token', devToken);

          if (!cancelled) {
            setUser(devUser);
            setToken(devToken);
          }
        }
      }
    } catch (err) {
      console.error('Telegram auth parse error:', err);
      const fallbackUser: TelegramUser = {
        id: 10001,
        username: 'player_fallback',
        first_name: 'Player Fallback',
      };
      if (!cancelled) {
        setUser(fallbackUser);
        setToken('dev_token_fallback');
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }

    return () => {
      cancelled = true;
    };
  }, []);

  return { user, token, loading };
}
