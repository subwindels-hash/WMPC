import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/remainingEnterpriseSteps.service.js';
import * as multiTenant from '../services/enterpriseMultiTenant.service.js';
import * as integrationHub from '../services/integrationHub.service.js';
import { successResponse } from '../utils/response.js';

// Step 274 — Integration Hub
export const integrationCtrl = {
  async list(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await integrationHub.listConnectors()); } catch (e) { next(e); } },
  async register(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await integrationHub.registerConnector(req.body), 201); } catch (e) { next(e); } },
  async toggle(req: Request, res: Response, next: NextFunction) { try { const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body); successResponse(res, await integrationHub.toggleConnector(req.params.code, enabled)); } catch (e) { next(e); } },
  async test(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await integrationHub.testConnector(req.params.code)); } catch (e) { next(e); } },
  async categories(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, integrationHub.getCategories()); } catch (e) { next(e); } },
};

// Step 275 — Multi-Tenant
export const tenantCtrl = {
  async createOrg(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await multiTenant.createOrganization({ ...req.body, ownerId: req.user!.userId }), 201); } catch (e) { next(e); } },
  async listOrgs(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await multiTenant.listOrganizations()); } catch (e) { next(e); } },
  async createBranch(req: Request, res: Response, next: NextFunction) { try { const orgId = z.number().parse(Number(req.params.orgId)); successResponse(res, await multiTenant.createBranch(orgId, req.body), 201); } catch (e) { next(e); } },
  async addMember(req: Request, res: Response, next: NextFunction) { try { const orgId = z.number().parse(Number(req.params.orgId)); const { userId, role } = z.object({ userId: z.number(), role: z.string().optional() }).parse(req.body); successResponse(res, await multiTenant.addMember(orgId, userId, role)); } catch (e) { next(e); } },
};

// Step 276 — AI Agent Ecosystem
export const agentCtrl = {
  async roles(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, svc.listAgentRoles()); } catch (e) { next(e); } },
  async register(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.registerCommerceAgent(req.body), 201); } catch (e) { next(e); } },
  async list(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listCommerceAgents()); } catch (e) { next(e); } },
  async toggle(req: Request, res: Response, next: NextFunction) { try { const { status } = z.object({ status: z.string() }).parse(req.body); successResponse(res, await svc.toggleAgent(z.number().parse(Number(req.params.id)), status)); } catch (e) { next(e); } },
};

// Step 277 — Global Commerce
export const globalCtrl = {
  async rates(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, svc.getExchangeRates()); } catch (e) { next(e); } },
  async convert(req: Request, res: Response, next: NextFunction) { try { const { amount, from, to } = z.object({ amount: z.number(), from: z.string(), to: z.string() }).parse(req.body); successResponse(res, svc.convertCurrency(amount, from, to)); } catch (e) { next(e); } },
  async currencies(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, svc.getSupportedCurrencies()); } catch (e) { next(e); } },
};

// Step 278 — Fraud & Risk
export const fraudCtrl = {
  async signals(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, svc.getRiskSignals()); } catch (e) { next(e); } },
  async evaluate(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.evaluateTransactionRisk(req.body)); } catch (e) { next(e); } },
};

// Step 279 — BI
export const biCtrl = {
  async executive(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.getExecutiveDashboard()); } catch (e) { next(e); } },
  async vendor(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.getVendorDashboard(req.user!.userId)); } catch (e) { next(e); } },
};

// Step 280 — Certification & DR
export const certCtrl = {
  async checklist(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, svc.getCertificationChecklist()); } catch (e) { next(e); } },
  async runTest(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.runCertificationTest(req.params.area)); } catch (e) { next(e); } },
  async drStatus(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.getDisasterRecoveryStatus()); } catch (e) { next(e); } },
};