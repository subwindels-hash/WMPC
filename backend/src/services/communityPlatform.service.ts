
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
const prisma = new PrismaClient(prismaClientOptions());
// Step 168 Community & Collaboration Platform
export function reputationScore(posts: number, likes: number, badges: number): { score: number; level: string } {
  const score = posts*5 + likes*2 + badges*20;
  let level='NEWBIE';
  if (score>=1000) level='LEADER';
  else if (score>=500) level='EXPERT';
  else if (score>=100) level='CONTRIBUTOR';
  return { score, level };
}
export function badgeEarned(criteria: { posts?: number; likes?: number }, userStats: { posts: number; likes: number }): boolean {
  if (criteria.posts && userStats.posts < criteria.posts) return false;
  if (criteria.likes && userStats.likes < criteria.likes) return false;
  return true;
}
export function moderationAction(severity: string): 'warn'|'remove'|'ban'|'feature' {
  switch(severity) {
    case 'low': return 'warn';
    case 'medium': return 'remove';
    case 'high': return 'ban';
    case 'positive': return 'feature';
    default: return 'warn';
  }
}
export function eventAttendance(capacity: number, registered: number): { occupancy: number; isFull: boolean } {
  return { occupancy: capacity?Math.round((registered/capacity)*100):0, isFull: registered>=capacity };
}
export async function createCommunityGroup(name: string, slug: string, description?: string, type='general', isPrivate=false, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('communityPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.communityGroup.create({ data: withTenantId({ name, slug, description, type, is_private:isPrivate, created_by:createdBy }) });
  });}
export async function createCommunityEvent(groupId: number | undefined, title: string, eventType='discussion', startTime: Date = new Date(), endTime?: Date, location?: string, isVirtual=false, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('communityPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.communityEvent.create({ data: withTenantId({ group_id:groupId, title, event_type:eventType, start_time:startTime, end_time:endTime, location, is_virtual:isVirtual, created_by:createdBy }) });
  });}
