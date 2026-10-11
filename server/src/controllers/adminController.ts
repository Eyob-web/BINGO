// server/src/controllers/adminController.ts
import { Request, Response } from 'express';
import { AdminService } from '../services/adminService';
import { pool } from '../config/db';

export async function getDashboardOverview(req: Request, res: Response) {
  try {
    const stats = await AdminService.getAnalyticsOverview();
    return res.json({ success: true, stats });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function listPendingDeposits(req: Request, res: Response) {
  try {
    const result = await pool.query(`
      SELECT d.*, u.username, u.first_name 
      FROM deposits d
      JOIN users u ON d.user_id = u.id
      WHERE d.status = 'PENDING'
      ORDER BY d.created_at ASC
    `);
    return res.json({ success: true, deposits: result.rows });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function listPendingWithdrawals(req: Request, res: Response) {
  try {
    const result = await pool.query(`
      SELECT w.*, u.username, u.first_name, u.balance
      FROM withdrawals w
      JOIN users u ON w.user_id = u.id
      WHERE w.status = 'PENDING'
      ORDER BY w.created_at ASC
    `);
    return res.json({ success: true, withdrawals: result.rows });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function handleApproveDeposit(req: Request, res: Response) {
  const adminId = (req as any).user.userId;
  const depositId = parseInt(String(req.params.id), 10);

  try {
    const result = await AdminService.approveDeposit(depositId, adminId);
    return res.json({ message: 'Deposit approved and balance credited', ...result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
}

export async function handleRejectDeposit(req: Request, res: Response) {
  const adminId = (req as any).user.userId;
  const depositId = parseInt(String(req.params.id), 10);
  const { reason } = req.body;

  try {
    const result = await AdminService.rejectDeposit(depositId, adminId, reason);
    return res.json({ success: true, message: 'Deposit rejected', result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
}

export async function handleProcessWithdrawal(req: Request, res: Response) {
  const adminId = (req as any).user.userId;
  const withdrawalId = parseInt(String(req.params.id), 10);
  const { payoutRef } = req.body;

  if (!payoutRef) {
    return res.status(400).json({ error: 'Payout transaction reference code is required' });
  }

  try {
    const result = await AdminService.processWithdrawal(withdrawalId, adminId, payoutRef);
    return res.json({ message: 'Withdrawal completed', ...result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
}

export async function handleRejectWithdrawal(req: Request, res: Response) {
  const adminId = (req as any).user.userId;
  const withdrawalId = parseInt(String(req.params.id), 10);
  const { reason } = req.body;

  try {
    const result = await AdminService.rejectWithdrawal(withdrawalId, adminId, reason);
    return res.json({ message: 'Withdrawal rejected and balance refunded', ...result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
}