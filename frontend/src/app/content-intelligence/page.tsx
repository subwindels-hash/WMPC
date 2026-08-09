'use client';
import ContentIntelligenceManager from '@/components/contentIntelligence/ContentIntelligenceManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Content Intelligence Platform — Step 187</h1>
      <p className="text-xs text-gray-500">DAM, image/video/audio/document management, AI image/video tagging, OCR, speech-to-text, video transcoding, AI content classification, brand asset libraries, CDN optimization, copyright tracking, content moderation. Pure contentTypeByExtension, tagConfidence, classificationScore, transcodeProgress, copyrightCheck, moderationFlag. Reuses Step 151 DAM + Step 142 CMS + Step 149 AiModel — no second media stack.</p>
      <ContentIntelligenceManager />
    </div>
  );
}
