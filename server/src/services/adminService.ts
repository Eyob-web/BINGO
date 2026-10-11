// server/src/services/adminService.ts
import { pool } from '../config/db';

export class AdminService {
  /**
   * Approve Deposit Request
   * Credits user's balance and records in balance_logs
   */
  public static async approveDeposit(depositId: number, adminId: number) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Fetch deposit record with row lock
      const depRes = await client.query(
        'SELECT id, user_id, amount, status FROM deposits WHERE id = $1 FOR UPDATE',
        [depositId]
      );

      if (depRes.rows.length === 0) throw new Error('Deposit not found');
      const deposit = depRes.rows[0];

      if (deposit.status !== 'PENDING') {
        throw new Error(`Cannot approve deposit that is already ${deposit.status}`);
      }

      const amount = parseFloat(deposit.amount);
      const userId = deposit.user_id;

      // 2. Fetch current balance
      const userRes = await client.query(
        'SELECT balance FROM users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      const currentBalance = parseFloat(userRes.rows[0].balance);
      const newBalance = currentBalance + amount;

      // 3. Credit user's balance
      await client.query(
        'UPDATE users SET balance = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [newBalance, userId]
      );

      // 4. Mark deposit approved
      await client.query(
        `UPDATE deposits 
         SET status = 'APPROVED', reviewed_by = $1, resolved_at = CURRENT_TIMESTAMP 
         WHERE id = $2`,
        [adminId, depositId]
      );

      // 5. Immutable balance log
      await client.query(
        `INSERT INTO balance_logs (user_id, change_amount, balance_before, balance_after, reason, reference_id)
         VALUES ($1, $2, $3, $4, 'DEPOSIT', $5)`,
        [userId, amount, currentBalance, newBalance, depositId]
      );

      await client.query('COMMIT');
      return { success: true, userId, creditedAmount: amount, newBalance };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Reject Deposit Request
   */
  public static async rejectDeposit(depositId: number, adminId: number, reason: string) {
    const query = `
      UPDATE deposits 
      SET status = 'REJECTED', reviewed_by = $1, rejection_reason = $2, resolved_at = CURRENT_TIMESTAMP
      WHERE id = $3 AND status = 'PENDING'
      RETURNING id, user_id, amount, status;
    `;
    const result = await pool.query(query, [adminId, reason || 'Invalid reference or receipt', depositId]);
    if (result.rows.length === 0) {
      throw new Error('Deposit not found or already processed');
    }
    return result.rows[0];
  }

  /**
   * Process Withdrawal (Confirm Admin sent funds via Telebirr/CBE Birr/M-Pesa)
   */
  public static async processWithdrawal(withdrawalId: number, adminId: number, payoutRef: string) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const withRes = await client.query(
        'SELECT id, user_id, amount, status FROM withdrawals WHERE id = $1 FOR UPDATE',
        [withdrawalId]
      );

      if (withRes.rows.length === 0) throw new Error('Withdrawal not found');
      const withdrawal = withRes.rows[0];

      if (withdrawal.status !== 'PENDING') {
        throw new Error(`Cannot process withdrawal that is already ${withdrawal.status}`);
      }

      const amount = parseFloat(withdrawal.amount);
      const userId = withdrawal.user_id;

      // Deduct from locked_balance (funds officially left system)
      await client.query(
        `UPDATE users 
         SET locked_balance = locked_balance - $1, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $2`,
        [amount, userId]
      );

      // Mark withdrawal as PROCESSED
      await client.query(
        `UPDATE withdrawals 
         SET status = 'PROCESSED', payout_ref = $1, reviewed_by = $2, resolved_at = CURRENT_TIMESTAMP 
         WHERE id = $3`,
        [payoutRef.trim(), adminId, withdrawalId]
      );

      await client.query('COMMIT');
      return { success: true, withdrawalId, payoutRef };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Reject Withdrawal Request (Refunds locked funds back to available balance)
   */
  public static async rejectWithdrawal(withdrawalId: number, adminId: number, reason: string) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const withRes = await client.query(
        'SELECT id, user_id, amount, status FROM withdrawals WHERE id = $1 FOR UPDATE',
        [withdrawalId]
      );

      if (withRes.rows.length === 0) throw new Error('Withdrawal not found');
      const withdrawal = withRes.rows[0];

      if (withdrawal.status !== 'PENDING') {
        throw new Error(`Cannot reject withdrawal that is already ${withdrawal.status}`);
      }

      const amount = parseFloat(withdrawal.amount);
      const userId = withdrawal.user_id;

      // Fetch user's balances
      const userRes = await client.query(
        'SELECT balance, locked_balance FROM users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      const currentBalance = parseFloat(userRes.rows[0].balance);
      const refundedBalance = currentBalance + amount;

      // Unlock funds back to available balance
      await client.query(
        `UPDATE users 
         SET balance = balance + $1, 
             locked_balance = locked_balance - $1, 
             updated_at = CURRENT_TIMESTAMP 
         WHERE id = $2`,
        [amount, userId]
      );

      // Mark rejected
      await client.query(
        `UPDATE withdrawals 
         SET status = 'REJECTED', reviewed_by = $1, rejection_reason = $2, resolved_at = CURRENT_TIMESTAMP 
         WHERE id = $3`,
        [adminId, reason || 'Account details mismatch', withdrawalId]
      );

      // Log refund
      await client.query(
        `INSERT INTO balance_logs (user_id, change_amount, balance_before, balance_after, reason, reference_id)
         VALUES ($1, $2, $3, $4, 'WITHDRAW_REJECT', $5)`,
        [userId, amount, currentBalance, refundedBalance, withdrawalId]
      );

      await client.query('COMMIT');
      return { success: true, refundedAmount: amount };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Analytics Dashboard KPIs
   */
  public static async getAnalyticsOverview() {
    const statsQuery = `
      SELECT 
        (SELECT COUNT(*) FROM users) as total_users,
        (SELECT COALESCE(SUM(amount), 0) FROM deposits WHERE status = 'APPROVED') as total_deposited,
        (SELECT COALESCE(SUM(amount), 0) FROM withdrawals WHERE status = 'PROCESSED') as total_withdrawn,
        (SELECT COUNT(*) FROM deposits WHERE status = 'PENDING') as pending_deposits_count,
        (SELECT COUNT(*) FROM withdrawals WHERE status = 'PENDING') as pending_withdrawals_count,
        (SELECT COALESCE(SUM(rake_amount), 0) FROM game_rounds) as total_rake_revenue;
    `;
    const res = await pool.query(statsQuery);
    return res.rows[0];
  }
}