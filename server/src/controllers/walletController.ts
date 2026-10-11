// server/src/controllers/walletController.ts
import { Request, Response } from 'express';
import { WalletService } from '../services/walletService';

export async function getWalletSummary(req: Request, res: Response) {
  const userId = (req as any).user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const wallet = await WalletService.getUserWallet(userId);
    return res.json({ success: true, wallet });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
}

export async function handleDepositSubmit(req: Request, res: Response) {
  const userId = (req as any).user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const { amount, paymentMethod, transactionRef, screenshotUrl } = req.body;

  if (!amount || !paymentMethod || (!transactionRef?.trim() && !screenshotUrl?.trim())) {
    return res.status(400).json({ error: 'Amount, payment method, and a screenshot or transaction reference are required' });
  }

  try {
    const deposit = await WalletService.submitDeposit({
      userId,
      amount: parseFloat(amount),
      paymentMethod,
      transactionRef,
      screenshotUrl,
    });

    return res.status(201).json({
      success: true,
      message: 'Deposit request submitted successfully. Awaiting admin review.',
      deposit,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
}

export async function handleWithdrawSubmit(req: Request, res: Response) {
  const userId = (req as any).user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const { amount, paymentMethod, accountNumber, accountName } = req.body;

  if (!amount || !paymentMethod || !accountNumber || !accountName) {
    return res.status(400).json({ error: 'All withdrawal fields are required' });
  }

  try {
    const withdrawal = await WalletService.submitWithdrawal({
      userId,
      amount: parseFloat(amount),
      paymentMethod,
      accountNumber,
      accountName,
    });

    return res.status(201).json({
      success: true,
      message: 'Withdrawal submitted and funds locked. Admin will process payout shortly.',
      withdrawal,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
}
