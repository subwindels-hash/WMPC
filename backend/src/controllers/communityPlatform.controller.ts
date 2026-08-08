
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/communityPlatform.service.js';
import { successResponse } from '../utils/response.js';
export async function createGroup(req: Request, res: Response, next: NextFunction) { try { const { name, slug, description, type, isPrivate }=z.object({ name:z.string(), slug:z.string(), description:z.string().optional(), type:z.string().optional(), isPrivate:z.boolean().optional() }).parse(req.body); successResponse(res, await svc.createCommunityGroup(name,slug,description,type,isPrivate,(req as any).user?.userId),201); } catch (e) { next(e); } }
export async function createEvent(req: Request, res: Response, next: NextFunction) { try { const { groupId, title, eventType, startTime, endTime, location, isVirtual }=z.object({ groupId:z.number().optional(), title:z.string(), eventType:z.string().optional(), startTime:z.string(), endTime:z.string().optional(), location:z.string().optional(), isVirtual:z.boolean().optional() }).parse(req.body); successResponse(res, await svc.createCommunityEvent(groupId,title,eventType,new Date(startTime),endTime?new Date(endTime):undefined,location,isVirtual,(req as any).user?.userId),201); } catch (e) { next(e); } }
