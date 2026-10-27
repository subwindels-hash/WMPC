// ============================================================
// Vendor Invoicing routes
// ============================================================

import { Router } from 'express';
import * as invoiceController from '../controllers/invoice.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

// Vendor (self-service) — role enforced in the controller
router.get('/invoices', authenticate, invoiceController.listInvoices);
router.post('/invoices', authenticate, invoiceController.createInvoice);
router.get('/invoices/:id', authenticate, invoiceController.getInvoice);
router.put('/invoices/:id', authenticate, invoiceController.updateInvoice);
router.post('/invoices/:id/issue', authenticate, invoiceController.issueInvoice);
router.post('/invoices/:id/send', authenticate, invoiceController.sendInvoice);
router.post('/invoices/:id/cancel', authenticate, invoiceController.cancelInvoice);
router.get('/invoices/:id/pdf', authenticate, invoiceController.downloadInvoicePdf);
router.get('/invoices/:id/receipt', authenticate, invoiceController.getInvoiceReceipt);

// Customer (self-service) — role enforced in the controller
router.get('/customer/invoices', authenticate, invoiceController.listCustomerInvoices);
router.get('/customer/invoices/:id', authenticate, invoiceController.getCustomerInvoice);
router.get('/customer/invoices/:id/pdf', authenticate, invoiceController.downloadCustomerInvoicePdf);
router.post('/customer/invoices/:id/pay', authenticate, invoiceController.initiatePayment);

// Secure public link (token) — no authentication required
router.get('/public/invoices/:token', invoiceController.viewInvoiceByToken);
router.get('/public/invoices/:token/pdf', invoiceController.downloadInvoicePdfByToken);

export { router as invoiceRoutes };
