import { Request, Response, NextFunction } from 'express';
import {
  createSession,
  listMySessions,
  getSessionForUser,
  sendMessage,
  submitFeedback,
  escalateSession,
} from '../services/commerceAssistant.service.js';

export async function createSessionHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const session = await createSession(Number(req.user?.userId), req.body?.title);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
}

export async function listSessionsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const sessions = await listMySessions(Number(req.user?.userId), Number(req.query?.limit) || 20);
    res.json(sessions);
  } catch (err) {
    next(err);
  }
}

export async function getSessionHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const session = await getSessionForUser(Number(req.user?.userId), String(req.params.sessionKey));
    res.json(session);
  } catch (err) {
    next(err);
  }
}

export async function sendMessageHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const content = String(req.body?.content ?? '').trim();
    if (!content) {
      res.status(400).json({ code: 'EMPTY_MESSAGE', message: 'message content is required' });
      return;
    }
    const result = await sendMessage(Number(req.user?.userId), String(req.params.sessionKey), content);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function feedbackHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const updated = await submitFeedback(Number(req.user?.userId), Number(req.params.messageId), Number(req.body?.rating), req.body?.comment);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function escalateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const session = await escalateSession(Number(req.user?.userId), String(req.params.sessionKey));
    res.json(session);
  } catch (err) {
    next(err);
  }
}
