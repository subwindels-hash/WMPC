
'use client';
export default function CommunityPlatformPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Community & Collaboration Platform — Step 168</h1>
      <p className="text-xs text-gray-500">Discussion forums, product/vendor/customer communities, Q&A, knowledge sharing, reputation system, badges, events, webinars, community moderation, AI community assistant. Pure reputationScore posts*5+likes*2+badges*20 → level NEWBIE/CONTRIBUTOR/EXPERT/LEADER, badgeEarned criteria posts/likes, moderationAction warn/remove/ban/feature severity, eventAttendance capacity/registered occupancy/isFull.</p>
      <div className="border rounded p-4"><h3 className="font-semibold">Community — groups, events, webinars, reputation, badges, moderation, AI assistant, Q&A, forums + communities</h3><div className="text-xs text-gray-500 mt-2">CommunityGroup name/slug/description/type product/vendor/customer/general/is_private/member_count/created_by + CommunityEvent group_id/title/description/event_type discussion/webinar/meetup/start_time/end_time/location/is_virtual + CommunityWebinar event_id/host_id/meeting_url/recording_url/attendees_count + ReputationScore user_id unique/score/level NEWBIE/CONTRIBUTOR/EXPERT/LEADER/badges + Badge name/slug/description/icon_url/criteria + UserBadge user_id/badge_id/earned_at unique + CommunityModeration target_type topic/post/user/target_id/action warn/remove/ban/feature/moderator_id/reason + AiCommunityAssistant query/response/context + QaItem question/answer/category/is_answered/views. Reuses ForumCategory/ForumTopic/ForumPost/CommunityProduct/CommunityMember/CommunityPost/FaqItem.</div></div>
    </div>
  );
}
