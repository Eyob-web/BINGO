// server/src/auth/authService.ts
import jwt from 'jsonwebtoken';
import { pool } from '../config/db';
import { TelegramUser } from './telegramAuth';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be configured in production');
  }
  return 'development-only-jwt-secret-change-me';
}

export interface AuthSession {
  token: string;
  user: {
    id: number;
    username: string | null;
    firstName: string;
    balance: number;
    lockedBalance: number;
    availableBalance: number;
    isBanned: boolean;
  };
}

export async function authenticateOrRegisterUser(tgUser: TelegramUser): Promise<AuthSession> {
  const query = `
    INSERT INTO users (id, username, first_name, balance, locked_balance)
    VALUES ($1, $2, $3, 0.00, 0.00)
    ON CONFLICT (id) DO UPDATE 
    SET username = EXCLUDED.username, 
        first_name = EXCLUDED.first_name,
        updated_at = CURRENT_TIMESTAMP
    RETURNING id, username, first_name, balance, locked_balance, is_banned;
  `;

  const result = await pool.query(query, [
    tgUser.id,
    tgUser.username || null,
    tgUser.first_name,
  ]);

  const row = result.rows[0];
  const balance = parseFloat(row.balance);
  const lockedBalance = parseFloat(row.locked_balance);

  const payload = {
    userId: row.id,
    username: row.username,
  };

  const token = jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });

  return {
    token,
    user: {
      id: Number(row.id),
      username: row.username,
      firstName: row.first_name,
      balance,
      lockedBalance,
      availableBalance: Math.round((balance - lockedBalance) * 100) / 100,
      isBanned: row.is_banned,
    },
  };
}

export function verifySessionToken(token: string): { userId: number; username: string | null } | null {
  try {
    return jwt.verify(token, getJwtSecret()) as { userId: number; username: string | null };
  } catch {
    return null;
  }
}
