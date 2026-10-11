// server/src/controllers/authController.ts
import { Request, Response } from 'express';
import { verifyTelegramInitData } from '../auth/telegramAuth';
import { authenticateOrRegisterUser } from '../auth/authService';

export async function handleTelegramLogin(req: Request, res: Response) {
  const { initData } = req.body;
  if (!initData) {
    return res.status(400).json({ error: 'Missing initData parameter' });
  }

  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    return res.status(500).json({ error: 'BOT_TOKEN is not configured on server' });
  }

  const tgUser = verifyTelegramInitData(initData, botToken);
  if (!tgUser) {
    return res.status(401).json({ error: 'Invalid or forged Telegram authentication' });
  }

  try {
    const session = await authenticateOrRegisterUser(tgUser);

    if (session.user.isBanned) {
      return res.status(403).json({ error: 'This account has been suspended' });
    }

    return res.json({
      success: true,
      token: session.token,
      user: session.user,
    });
  } catch (err: any) {
    console.error('Telegram login error:', err);
    return res.status(500).json({ error: 'Database error during authentication' });
  }
}