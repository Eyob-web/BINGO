import { Router } from 'express';
import { getWalletSummary, handleDepositSubmit, handleWithdrawSubmit } from '../controllers/walletController';
import { requireAuth } from './adminRoutes';

const router = Router();

router.get('/summary', requireAuth, getWalletSummary);
router.post('/deposit', requireAuth, handleDepositSubmit);
router.post('/withdraw', requireAuth, handleWithdrawSubmit);

export default router;
