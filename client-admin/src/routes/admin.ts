// server/src/routes/admin.ts
import { Router, Request, Response } from 'express';

// Runtime configuration object
export const runtimeGameConfig = {
  lobbyDurationSeconds: 45,
  countdownDurationSeconds: 5,
  ballDrawIntervalSeconds: 3.5,
  defaultStakeAmount: 10,
  maxCardsPerPlayer: 4,
  platformRakePercentage: 15,
  minPlayersToStart: 2,
};

export const adminRouter = Router();

// If you don't have requireAdmin defined elsewhere, use this pass-through for now:
export const requireAdmin = (req: Request, res: Response, next: Function) => {
  next();
};

adminRouter.get('/settings', requireAdmin, async (_req: Request, res: Response) => {
  res.json({
    success: true,
    config: runtimeGameConfig,
  });
});

adminRouter.patch('/settings', requireAdmin, async (req: Request, res: Response) => {
  try {
    const {
      lobbyDurationSeconds,
      countdownDurationSeconds,
      ballDrawIntervalSeconds,
      defaultStakeAmount,
      maxCardsPerPlayer,
      platformRakePercentage,
      minPlayersToStart,
    } = req.body;

    if (lobbyDurationSeconds !== undefined) {
      runtimeGameConfig.lobbyDurationSeconds = Math.max(10, Math.min(300, Number(lobbyDurationSeconds)));
    }
    if (countdownDurationSeconds !== undefined) {
      runtimeGameConfig.countdownDurationSeconds = Math.max(3, Math.min(30, Number(countdownDurationSeconds)));
    }
    if (ballDrawIntervalSeconds !== undefined) {
      runtimeGameConfig.ballDrawIntervalSeconds = Math.max(2, Math.min(10, Number(ballDrawIntervalSeconds)));
    }
    if (defaultStakeAmount !== undefined) {
      runtimeGameConfig.defaultStakeAmount = Math.max(1, Number(defaultStakeAmount));
    }
    if (maxCardsPerPlayer !== undefined) {
      runtimeGameConfig.maxCardsPerPlayer = Math.max(1, Math.min(10, Number(maxCardsPerPlayer)));
    }
    if (platformRakePercentage !== undefined) {
      runtimeGameConfig.platformRakePercentage = Math.max(0, Math.min(50, Number(platformRakePercentage)));
    }
    if (minPlayersToStart !== undefined) {
      runtimeGameConfig.minPlayersToStart = Math.max(1, Number(minPlayersToStart));
    }

    res.json({
      success: true,
      message: 'Runtime game settings updated successfully',
      config: runtimeGameConfig,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to update settings' });
  }
});