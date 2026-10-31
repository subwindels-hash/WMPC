import { Router } from 'express';
import * as c from '../controllers/pos.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// POS terminal surface: cashiers sell, vendors/managers supervise.
// Cashiers can ONLY reach these routes — never vendor finance/admin APIs.
router.use(authenticate);

router.get('/ping', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.ping);

// Session
router.get('/me', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.myCashier);

// Catalogue lookup (product / SKU / barcode)
router.get('/lookup', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.lookup);
router.get('/availability', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.branchAvailability);

// Checkout + offline sync
router.post('/checkout', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.checkout);
router.post('/sync', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.syncOffline);
router.post('/transactions/:id/cancel', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.cancelTransaction);

// Shifts + cash
router.post('/shifts/open', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.openShift);
router.post('/shifts/close', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.closeShift);
router.get('/shifts', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.myShifts);
router.post('/cash-movements', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.cashMovement);

// Transaction history (cashier's own)
router.get('/transactions', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.myTransactions);

// Returns & refunds (cashier permission level enforced in the service)
router.post('/returns', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), async (req, res, next) => {
  try {
    const { createPosReturn } = await import('../services/retail/retailPos.service.js');
    const body = req.body as Record<string, unknown>;
    const result = await createPosReturn({
      actorUserId: req.user!.userId,
      posTransactionId: body.posTransactionId ? Number(body.posTransactionId) : undefined,
      orderId: body.orderId ? Number(body.orderId) : undefined,
      branchId: body.branchId ? Number(body.branchId) : undefined,
      type: body.type === 'EXCHANGE' ? 'EXCHANGE' : 'RETURN',
      reason: String(body.reason ?? ''),
      items: (body.items as Array<{ product_id: number; quantity: number; posTransactionItemId?: number }>) ?? [],
    });
    res.status(201).json({ success: true, data: result });
  } catch (e) { next(e); }
});
router.post('/returns/:id/approve', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), async (req, res, next) => {
  try {
    const { approvePosReturn } = await import('../services/retail/retailPos.service.js');
    const body = req.body as { approve?: boolean; note?: string };
    const result = await approvePosReturn({
      actorUserId: req.user!.userId,
      returnId: Number(req.params.id),
      approve: body.approve !== false,
      note: body.note,
    });
    res.json({ success: true, data: result });
  } catch (e) { next(e); }
});
router.post('/returns/:id/inspect', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), async (req, res, next) => {
  try {
    const { inspectAndRestockReturn } = await import('../services/retail/retailPos.service.js');
    const body = req.body as { resalable?: boolean; inspectionNotes?: string };
    const result = await inspectAndRestockReturn({
      actorUserId: req.user!.userId,
      returnId: Number(req.params.id),
      resalable: body.resalable !== false,
      inspectionNotes: body.inspectionNotes,
    });
    res.json({ success: true, data: result });
  } catch (e) { next(e); }
});
router.post('/returns/:id/refund', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), async (req, res, next) => {
  try {
    const { processPosRefund } = await import('../services/retail/retailPos.service.js');
    const body = req.body as { method?: string; providerReference?: string; simulatedConfirm?: boolean };
    const result = await processPosRefund({
      actorUserId: req.user!.userId,
      returnId: Number(req.params.id),
      method: (body.method as never) ?? 'CASH',
      providerReference: body.providerReference,
      simulatedConfirm: body.simulatedConfirm,
    });
    res.json({ success: true, data: result });
  } catch (e) { next(e); }
});

// Receipt search (reprint)
router.get('/receipts', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), async (req, res, next) => {
  try {
    const { searchReceipts } = await import('../services/retail/retailPos.service.js');
    const cashierMod = await import('../services/retail/retailStores.service.js');
    const cashier = await cashierMod.getCashierByUserId(req.user!.userId);
    if (!cashier) {
      // Vendor/admin can pass an explicit vendorId.
      const vendorId = Number(req.query.vendorId);
      if (!vendorId) {
        res.status(400).json({ success: false, error: { code: 'VENDOR_REQUIRED' } });
        return;
      }
      const result = await searchReceipts(vendorId, {
        transactionNumber: typeof req.query.transactionNumber === 'string' ? req.query.transactionNumber : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      res.json({ success: true, data: result });
      return;
    }
    const result = await searchReceipts(cashier.store.vendor_id, {
      transactionNumber: typeof req.query.transactionNumber === 'string' ? req.query.transactionNumber : undefined,
      terminalId: cashier.terminal_id ?? undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    res.json({ success: true, data: result });
  } catch (e) { next(e); }
});

// Hardware self-tests
router.get('/hardware/kinds', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), async (_req, res, next) => {
  try {
    const { HARDWARE_DEVICE_KINDS } = await import('../services/retail/retailTypes.js');
    res.json({ success: true, data: HARDWARE_DEVICE_KINDS });
  } catch (e) { next(e); }
});
router.get('/hardware/:kind/guidance', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.hardwareGuidance);
router.post('/hardware/test', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.hardwareTest);
router.get('/hardware', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), c.hardwareList);

// Terminal heartbeat for the POS app status bar
router.post('/heartbeat', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), async (req, res, next) => {
  try {
    const { touchTerminalSeen } = await import('../services/retail/retailStores.service.js');
    const terminalId = Number((req.body as { terminalId?: number }).terminalId ?? 0);
    if (!terminalId) {
      res.status(400).json({ success: false, error: { code: 'TERMINAL_REQUIRED' } });
      return;
    }
    await touchTerminalSeen(terminalId);
    res.json({ success: true, data: { terminalId, seenAt: new Date().toISOString() } });
  } catch (e) { next(e); }
});

export { router as posRoutes };
