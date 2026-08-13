import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../utils/response.js';
import { getCurrencyRates, convertCurrency } from '../services/currencyRates.service.js';

export async function rates(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await getCurrencyRates());
  } catch (error) {
    next(error);
  }
}

export async function convert(req: Request, res: Response, next: NextFunction) {
  try {
    const amount = Number(req.query.amount);
    const to = String(req.query.to ?? '');
    const from = String(req.query.from ?? 'NGN');
    successResponse(res, await convertCurrency(amount, to, from));
  } catch (error) {
    next(error);
  }
}
