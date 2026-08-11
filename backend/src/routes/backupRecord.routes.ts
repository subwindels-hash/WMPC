import { Router } from 'express';
import {
  createBackupRecord,
  listBackupRecords,
  getBackupRecord,
  getLatestBackups,
  getBackupsNeedingVerification,
  getExpiredBackups,
  verifyBackup,
  getBackupStatistics,
  updateBackupRecord,
  deleteBackupRecord,
} from '../controllers/backupRecord.controller.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

// Public routes (read-only)
router.get('/', listBackupRecords);
router.get('/:id', getBackupRecord);
router.get('/latest', getLatestBackups);
router.get('/needing-verification', getBackupsNeedingVerification);
router.get('/expired', getExpiredBackups);
router.get('/statistics', getBackupStatistics);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createBackupRecord);
router.post('/:id/verify', verifyBackup);
router.patch('/:id', updateBackupRecord);
router.delete('/:id', deleteBackupRecord);

export default router;
