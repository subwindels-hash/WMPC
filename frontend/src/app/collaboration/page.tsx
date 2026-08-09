'use client';
import CollaborationManager from '@/components/collaboration/CollaborationManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Real-Time Collaboration Platform — Step 188</h1>
      <p className="text-xs text-gray-500">Team chat, secure messaging, voice/video calls, screen sharing, shared whiteboards, live document collaboration, shared workspaces, presence/cursors, file collaboration, meeting recording, AI meeting summaries, translation/live captions. Distinct from customer-facing Step 126 — internal enterprise collaboration. Pure workspacePermission, sessionTypeValid, messageSanitize, presenceState, aiMeetingSummary. Socket.io infra (Step 3/20) + Notification Center delivery.</p>
      <CollaborationManager />
    </div>
  );
}
