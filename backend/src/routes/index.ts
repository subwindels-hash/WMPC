import { Router } from 'express';
import { authRoutes } from './auth.routes.js';
import { userRoutes } from './user.routes.js';
import { adminRoutes } from './admin.routes.js';
import { orderRoutes } from './order.routes.js';
import { escrowRoutes } from './escrow.routes.js';
import { walletRoutes } from './wallet.routes.js';
import { fraudRoutes } from './fraud.routes.js';

export const router = Router();

// API v1 routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/admin', adminRoutes);
router.use('/orders', orderRoutes);
router.use('/escrow', escrowRoutes);
router.use('/wallet', walletRoutes);
router.use('/fraud', fraudRoutes);
