import { Router } from 'express';
import { handleTelegramLogin } from '../controllers/authController';

const router = Router();
router.post('/telegram', handleTelegramLogin);

export default router;
