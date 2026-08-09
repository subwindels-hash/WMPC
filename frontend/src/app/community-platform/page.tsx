'use client';
import CommunityPlatformManager from '@/components/communityPlatform/CommunityPlatformManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Community & Collaboration Platform — Step 168 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">Discussion forums, product/vendor/customer communities, Q&amp;A, knowledge sharing, reputation system, badges, events, webinars, moderation, AI assistant. Pure reputationScore score/level, badgeEarned, moderationAction warn/remove/ban/feature, eventAttendance occupancy/isFull.</p>
      <CommunityPlatformManager />
    </div>
  );
}
