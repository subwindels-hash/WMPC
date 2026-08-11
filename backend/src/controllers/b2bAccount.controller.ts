import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/b2bAccount.service.js';
import { successResponse } from '../utils/response.js';

export async function createB2BAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      companyName: z.string(),
      regNumber: z.string().optional(),
      contactEmail: z.string().email(),
      contactPhone: z.string().optional(),
      creditLimit: z.number().optional(),
      paymentTerms: z.string().optional(),
      status: z.string().optional(),
      ownerId: z.number(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createB2BAccount(data), 201);
  } catch (e) { next(e); }
}

export async function listB2BAccounts(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const ownerId = typeof req.query.ownerId === 'string' ? Number(req.query.ownerId) : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    successResponse(res, await svc.listB2BAccounts(status, ownerId, search));
  } catch (e) { next(e); }
}

export async function getB2BAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getB2BAccount(id));
  } catch (e) { next(e); }
}

export async function getB2BAccountByRegNumber(req: Request, res: Response, next: NextFunction) {
  try {
    const regNumber = z.string().parse(req.params.regNumber);
    successResponse(res, await svc.getB2BAccountByRegNumber(regNumber));
  } catch (e) { next(e); }
}

export async function getB2BAccountsByOwner(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = z.number().parse(Number(req.params.ownerId));
    successResponse(res, await svc.getB2BAccountsByOwner(ownerId));
  } catch (e) { next(e); }
}

export async function approveB2BAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.approveB2BAccount(id));
  } catch (e) { next(e); }
}

export async function suspendB2BAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.suspendB2BAccount(id));
  } catch (e) { next(e); }
}

export async function updateCreditLimit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const creditLimit = z.number().parse(req.body.creditLimit);
    successResponse(res, await svc.updateCreditLimit(id, creditLimit));
  } catch (e) { next(e); }
}

export async function updateB2BAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      companyName: z.string().optional(),
      regNumber: z.string().optional(),
      contactEmail: z.string().email().optional(),
      contactPhone: z.string().optional(),
      creditLimit: z.number().optional(),
      paymentTerms: z.string().optional(),
      status: z.string().optional(),
      ownerId: z.number().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateB2BAccount(id, data));
  } catch (e) { next(e); }
}

export async function deleteB2BAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteB2BAccount(id));
  } catch (e) { next(e); }
}
