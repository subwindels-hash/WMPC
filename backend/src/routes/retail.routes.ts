import { Router } from 'express';
import * as c from '../controllers/retail.controller.js';
import * as posCtrl from '../controllers/pos.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';
import { listShifts } from '../services/retail/retailStores.service.js';

const router = Router();

// Vendor + cashier + admin authenticated surface. Ownership is enforced
// inside every service (vendor_id filters) — one vendor can never read
// another vendor's stores, stock or transactions.
router.use(authenticate);

// Stores & branches
router.post('/stores', requireRoles('VENDOR', 'SUPER_ADMIN'), c.createStore);
router.get('/stores', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listStores);
router.put('/stores/:id', requireRoles('VENDOR', 'SUPER_ADMIN'), c.updateStore);
router.post('/branches', requireRoles('VENDOR', 'SUPER_ADMIN'), c.createBranch);
router.get('/branches', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listBranches);
router.put('/branches/:id', requireRoles('VENDOR', 'SUPER_ADMIN'), c.updateBranch);

// Terminals
router.post('/terminals', requireRoles('VENDOR', 'SUPER_ADMIN'), c.registerTerminal);
router.get('/terminals', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listTerminals);
router.patch('/terminals/:id/status', requireRoles('VENDOR', 'SUPER_ADMIN'), c.setTerminalStatus);

// Cashiers
router.post('/cashiers', requireRoles('VENDOR', 'SUPER_ADMIN'), c.createCashier);
router.get('/cashiers', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listCashiers);
router.patch('/cashiers/:id/status', requireRoles('VENDOR', 'SUPER_ADMIN'), c.setCashierStatus);

// Inventory
router.put('/inventory/stock', requireRoles('VENDOR', 'SUPER_ADMIN'), c.setStock);
router.get('/inventory', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN', 'CASHIER'), c.listInventory);
router.get('/inventory/movements', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listMovements);
router.get('/inventory/availability', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN', 'CASHIER'), c.availability);

// Suppliers & purchase orders
router.post('/suppliers', requireRoles('VENDOR', 'SUPER_ADMIN'), c.createSupplier);
router.get('/suppliers', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listSuppliers);
router.put('/suppliers/:id', requireRoles('VENDOR', 'SUPER_ADMIN'), c.updateSupplier);
router.post('/purchase-orders', requireRoles('VENDOR', 'SUPER_ADMIN'), c.createPo);
router.get('/purchase-orders', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listPos);
router.post('/purchase-orders/:id/advance', requireRoles('VENDOR', 'SUPER_ADMIN'), c.advancePo);
router.post('/purchase-orders/:id/receive', requireRoles('VENDOR', 'SUPER_ADMIN'), c.receivePo);
router.get('/goods-receipts', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listReceipts);
router.post('/supplier-returns', requireRoles('VENDOR', 'SUPER_ADMIN'), c.supplierReturn);

// Transfers
router.post('/transfers', requireRoles('VENDOR', 'SUPER_ADMIN'), c.createTransfer);
router.get('/transfers', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listTransfers);
router.post('/transfers/:id/advance', requireRoles('VENDOR', 'SUPER_ADMIN'), c.advanceTransfer);

// POS transactions & returns (vendor supervision)
router.get('/transactions', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listTransactions);
router.get('/returns', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.listReturns);

// Reporting
router.get('/reports/sales', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.salesOverview);
router.get('/reports/products', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.productPerformance);
router.get('/reports/valuation', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.inventoryValuation);
router.get('/reports/discrepancies', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), c.discrepancies);

// Shifts (vendor/manager view)
router.get('/shifts', requireRoles('VENDOR', 'SUPER_ADMIN', 'ADMIN'), async (req, res, next) => {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const branchId = req.query.branchId ? Number(req.query.branchId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await listShifts(req.user.userId, { branchId, status }));
  } catch (e) { next(e); }
});

// Demo (vendor-scoped seed)
router.post('/demo/seed', requireRoles('VENDOR'), c.seedDemo);

// POS session helpers shared with the terminal app
router.get('/pos-session', requireRoles('CASHIER', 'VENDOR', 'SUPER_ADMIN'), posCtrl.myCashier);

export { router as retailRoutes };
