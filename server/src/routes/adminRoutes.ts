// server/src/routes/adminRoutes.ts
import { Router, Request, Response, NextFunction } from 'express';
import { pool } from '../config/db';
import { verifySessionToken } from '../auth/authService';
import {
  getDashboardOverview,
  listPendingDeposits,
  listPendingWithdrawals,
  handleApproveDeposit,
  handleRejectDeposit,
  handleProcessWithdrawal,
  handleRejectWithdrawal,
} from '../controllers/adminController';

const router = Router();

// Middleware: Authenticate Session Token
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.split(' ')[1];
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  (req as any).user = payload;
  next();
}

// Middleware: Verify Admin Access
export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId = (req as any).user?.userId;
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const adminCheck = await pool.query(
      'SELECT id, role FROM admins WHERE telegram_id = $1 AND is_active = TRUE',
      [userId]
    );

    if (adminCheck.rows.length === 0) {
      res.status(403).json({ error: 'Admin access forbidden' });
      return;
    }

    (req as any).adminRole = adminCheck.rows[0].role;
    next();
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to verify admin status' });
    return;
  }
}

// Admin API endpoints
router.get('/overview', requireAuth, requireAdmin, getDashboardOverview);
router.get('/deposits/pending', requireAuth, requireAdmin, listPendingDeposits);
router.get('/withdrawals/pending', requireAuth, requireAdmin, listPendingWithdrawals);
router.post('/deposits/:id/approve', requireAuth, requireAdmin, handleApproveDeposit);
router.post('/deposits/:id/reject', requireAuth, requireAdmin, handleRejectDeposit);
router.post('/withdrawals/:id/process', requireAuth, requireAdmin, handleProcessWithdrawal);
router.post('/withdrawals/:id/reject', requireAuth, requireAdmin, handleRejectWithdrawal);

export default router;