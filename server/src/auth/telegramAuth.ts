// server/src/auth/telegramAuth.ts
import * as crypto from 'crypto';

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

const MAX_INIT_DATA_AGE_SECONDS = 24 * 60 * 60;

/**
 * Validates Telegram Mini App initData cryptographic signature.
 * Returns parsed Telegram user if authentic, or null if forged/expired.
 */
export function verifyTelegramInitData(rawInitData: string, botToken: string): TelegramUser | null {
  if (!rawInitData || !botToken) return null;

  const urlParams = new URLSearchParams(rawInitData);
  const receivedHash = urlParams.get('hash');
  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) return null;

  const authDate = Number(urlParams.get('auth_date'));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isInteger(authDate) || authDate <= 0 || Math.abs(now - authDate) > MAX_INIT_DATA_AGE_SECONDS) {
    return null;
  }

  // Remove the hash parameter from verification payload
  urlParams.delete('hash');

  // Sort keys alphabetically and format as key=value\nkey=value
  urlParams.sort();
  const dataCheckString = Array.from(urlParams.entries())
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  // Generate secret key: HMAC-SHA256("WebAppData", botToken)
  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  // Calculate hash: HMAC-SHA256(dataCheckString, secretKey)
  const calculatedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest();

  const suppliedHash = Buffer.from(receivedHash, 'hex');

  // Check signature match
  if (suppliedHash.length !== calculatedHash.length || !crypto.timingSafeEqual(suppliedHash, calculatedHash)) {
    return null;
  }

  // Parse user payload
  const userJson = urlParams.get('user');
  if (!userJson) return null;

  try {
    const user = JSON.parse(userJson) as TelegramUser;
    if (!Number.isSafeInteger(user.id) || user.id <= 0 || !user.first_name) return null;
    return user;
  } catch {
    return null;
  }
}
