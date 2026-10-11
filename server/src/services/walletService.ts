// server/src/services/walletService.ts
import { pool } from '../config/db';

export interface DepositRequestInput {
  userId: number;
  amount: number;
  paymentMethod: string; // 'telebirr' | 'cbe_birr' | 'mpesa'
  transactionRef?: string;
  screenshotUrl?: string;
}

export interface WithdrawRequestInput {
  userId: number;
  amount: number;
  paymentMethod: string;
  accountNumber: string;
  accountName: string;
}

export class WalletService {
  /**
   * Submit Deposit Request
   * Rejects immediately if the transactionRef code was ever used before.
   */
  public static async submitDeposit(input: DepositRequestInput) {
    const { userId, amount, paymentMethod, transactionRef, screenshotUrl } = input;

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Deposit amount must be greater than zero');
    }

    const normalizedRef = transactionRef?.trim().toUpperCase() || null;
    const normalizedScreenshot = screenshotUrl?.trim() || null;
    if (!normalizedRef && !normalizedScreenshot) {
      throw new Error('A transaction reference or payment screenshot is required');
    }

    const query = `
      INSERT INTO deposits (user_id, amount, payment_method, transaction_ref, screenshot_url, status)
      VALUES ($1, $2, $3, $4, $5, 'PENDING')
      RETURNING id, user_id, amount, payment_method, transaction_ref, status, created_at;
    `;

    try {
      const result = await pool.query(query, [
        userId,
        amount,
        paymentMethod.toLowerCase(),
        normalizedRef,
        normalizedScreenshot,
      ]);
      return result.rows[0];
    } catch (err: any) {
      if (err.code === '23505') { // Postgres unique_violation code
        throw new Error('This transaction reference ID has already been submitted.');
      }
      throw err;
    }
  }

  /**
   * Submit Withdrawal Request (Atomic Lock)
   * Deducts from `balance` and moves into `locked_balance` so user cannot spend it while waiting for payout.
   */
  public static async submitWithdrawal(input: WithdrawRequestInput) {
    const { userId, amount, paymentMethod, accountNumber, accountName } = input;

    if (amount <= 0) {
      throw new Error('Withdrawal amount must be greater than zero');
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // 1. Fetch and Lock the User row (Row-level lock to prevent concurrent double-spending)
      const userRes = await client.query(
        'SELECT balance, locked_balance, is_banned FROM users WHERE id = $1 FOR UPDATE',
        [userId]
      );

      if (userRes.rows.length === 0) {
        throw new Error('User not found');
      }

      const user = userRes.rows[0];
      if (user.is_banned) {
        throw new Error('Account is banned');
      }

      const balance = parseFloat(user.balance);
      const lockedBalance = parseFloat(user.locked_balance);
      const availableBalance = Math.round((balance - lockedBalance) * 100) / 100;

      if (amount > availableBalance) {
        throw new Error(`Insufficient funds. Available: ${availableBalance} ETB, Requested: ${amount} ETB`);
      }

      // 2. Lock the requested funds
      await client.query(
        `UPDATE users 
         SET balance = balance - $1, 
             locked_balance = locked_balance + $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [amount, userId]
      );

      // 3. Create Withdrawal Record
      const withdrawRes = await client.query(
        `INSERT INTO withdrawals (user_id, amount, payment_method, account_number, account_name, status)
         VALUES ($1, $2, $3, $4, $5, 'PENDING')
         RETURNING id, user_id, amount, payment_method, account_number, account_name, status, created_at`,
        [userId, amount, paymentMethod.toLowerCase(), accountNumber.trim(), accountName.trim()]
      );

      const withdrawal = withdrawRes.rows[0];

      // 4. Save/Update default payment profile for future convenience
      await client.query(
        `INSERT INTO user_payment_profiles (user_id, payment_method, account_number, account_name)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING`,
        [userId, paymentMethod.toLowerCase(), accountNumber.trim(), accountName.trim()]
      );

      // 5. Record to immutable balance_logs
      await client.query(
        `INSERT INTO balance_logs (user_id, change_amount, balance_before, balance_after, reason, reference_id)
         VALUES ($1, $2, $3, $4, 'WITHDRAW_LOCK', $5)`,
        [userId, -amount, balance, balance - amount, withdrawal.id]
      );

      await client.query('COMMIT');
      return withdrawal;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Get User Wallet Summary & Recent Transactions
   */
  public static async getUserWallet(userId: number) {
    const userRes = await pool.query(
      'SELECT id, balance, locked_balance FROM users WHERE id = $1',
      [userId]
    );

    if (userRes.rows.length === 0) throw new Error('User not found');

    const u = userRes.rows[0];
    const balance = parseFloat(u.balance);
    const lockedBalance = parseFloat(u.locked_balance);

    // Fetch saved payout profiles
    const profiles = await pool.query(
      'SELECT payment_method, account_number, account_name FROM user_payment_profiles WHERE user_id = $1 ORDER BY id DESC LIMIT 1',
      [userId]
    );

    // Fetch recent 5 deposits
    const deposits = await pool.query(
      'SELECT id, amount, payment_method, transaction_ref, status, created_at FROM deposits WHERE user_id = $1 ORDER BY id DESC LIMIT 5',
      [userId]
    );

    // Fetch recent 5 withdrawals
    const withdrawals = await pool.query(
      'SELECT id, amount, payment_method, account_number, status, created_at FROM withdrawals WHERE user_id = $1 ORDER BY id DESC LIMIT 5',
      [userId]
    );

    return {
      balance,
      lockedBalance,
      availableBalance: Math.round((balance - lockedBalance) * 100) / 100,
      savedProfile: profiles.rows[0] || null,
      recentDeposits: deposits.rows,
      recentWithdrawals: withdrawals.rows,
    };
  }
}
