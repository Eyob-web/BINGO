import { Router, Request, Response } from 'express';
import { pool } from '../config/db';
import { requireAdmin, requireAuth } from './adminRoutes';

export const paymentMethodsRouter = Router();

paymentMethodsRouter.get('/active', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT id, name, account_type, account_number, account_holder, min_amount, max_amount, deposit_enabled, withdraw_enabled, instructions
       FROM payment_methods
       WHERE deposit_enabled = TRUE OR withdraw_enabled = TRUE
       ORDER BY account_type ASC, name ASC`,
    );
    res.json({ success: true, methods: result.rows });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch payment methods' });
  }
});

paymentMethodsRouter.post('/admin/save', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const {
    id,
    name,
    account_type,
    account_number,
    account_holder,
    min_amount,
    max_amount,
    deposit_enabled,
    withdraw_enabled,
    instructions,
  } = req.body;

  if (!id || !name || !account_number || !account_holder || !account_type) {
    res.status(400).json({ success: false, error: 'Missing required banking fields' });
    return;
  }

  try {
    await pool.query(
      `INSERT INTO payment_methods
       (id, name, account_type, account_number, account_holder, min_amount, max_amount, deposit_enabled, withdraw_enabled, instructions, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         account_type = EXCLUDED.account_type,
         account_number = EXCLUDED.account_number,
         account_holder = EXCLUDED.account_holder,
         min_amount = EXCLUDED.min_amount,
         max_amount = EXCLUDED.max_amount,
         deposit_enabled = EXCLUDED.deposit_enabled,
         withdraw_enabled = EXCLUDED.withdraw_enabled,
         instructions = EXCLUDED.instructions,
         updated_at = NOW()`,
      [
        id.toLowerCase().trim().replace(/\s+/g, '_'),
        name.trim(),
        account_type,
        account_number.trim(),
        account_holder.trim(),
        min_amount || 20,
        max_amount || 50000,
        deposit_enabled ?? true,
        withdraw_enabled ?? true,
        instructions || '',
      ],
    );

    res.json({ success: true, message: 'Payment method configured successfully' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update payment method' });
  }
});

paymentMethodsRouter.delete('/admin/:id', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    await pool.query('DELETE FROM payment_methods WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Payment method removed' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to delete payment method' });
  }
});
