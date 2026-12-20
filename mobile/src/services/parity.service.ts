import api from "../api/client";

function unwrap<T>(res: { data?: { data?: T } }): T {
  return (res?.data?.data ?? (null as unknown)) as T;
}

// ---- Courses (/courses/:productId/*) ----

export interface CourseLesson {
  id: number;
  title: string;
  content_type?: string;
  duration_minutes?: number | null;
  video_url?: string | null;
  content?: string | null;
}

export interface CourseChapter {
  id: number;
  title: string;
  position: number;
  lessons?: CourseLesson[];
}

export interface CourseEnrollment {
  id: number;
  progress_pct?: number;
  completed_lessons?: number[];
  status?: string;
}

export async function getCourseChapters(productId: number): Promise<CourseChapter[]> {
  const data = unwrap<CourseChapter[]>(await api.get(`/courses/${productId}/chapters`));
  return Array.isArray(data) ? data : [];
}

export async function getCourseEnrollment(productId: number): Promise<CourseEnrollment | null> {
  try {
    return unwrap<CourseEnrollment | null>(await api.get(`/courses/${productId}/enrollment`));
  } catch {
    return null;
  }
}

export async function enrollInCourse(productId: number): Promise<CourseEnrollment> {
  return unwrap<CourseEnrollment>(await api.post(`/courses/${productId}/enroll`));
}

export async function updateCourseProgress(productId: number, lessonId: number, completed = true) {
  return unwrap<unknown>(
    await api.post(`/courses/${productId}/progress`, { lessonId, completed }),
  );
}

// ---- Flights (/ng/flights/*) ----

export interface FlightOffer {
  id?: string | number;
  offerId?: string;
  airlineCode?: string;
  airlineName?: string;
  flightNumber?: string;
  origin: string;
  destination: string;
  departureTime?: string;
  arrivalTime?: string;
  cabin?: string;
  price: number;
  currency: string;
}

export interface FlightBookingRecord {
  id: number;
  booking_ref?: string;
  status: string;
  origin?: string;
  destination?: string;
  total_amount?: number | string;
  currency?: string;
  created_at?: string;
}

export async function searchFlights(params: {
  origin: string;
  destination: string;
  departureDate: string;
  adults?: number;
  cabin?: string;
}): Promise<FlightOffer[]> {
  const res = await api.get("/ng/flights/search", { params });
  const raw = res?.data?.data;
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.offers)) return raw.offers;
  return [];
}

export async function getMyFlightBookings(): Promise<FlightBookingRecord[]> {
  const raw = unwrap<FlightBookingRecord[] | { items?: FlightBookingRecord[] }>(
    await api.get("/ng/flights/bookings"),
  );
  if (Array.isArray(raw)) return raw;
  if (raw && Array.isArray(raw.items)) return raw.items;
  return [];
}

// ---- Installments (/installments/*) ----

export interface InstallmentSchedule {
  id: number;
  sequence_number?: number;
  due_date: string;
  amount: number | string;
  status: string;
}

export interface InstallmentPlan {
  id: number;
  product_id: number;
  total_amount: number | string;
  paid_amount?: number | string;
  installment_count?: number;
  status: string;
  currency?: string;
  product?: { id: number; name: string };
  schedules?: InstallmentSchedule[];
}

export async function getMyInstallmentPlans(): Promise<InstallmentPlan[]> {
  const data = unwrap<InstallmentPlan[]>(await api.get("/installments/my/plans"));
  return Array.isArray(data) ? data : [];
}

export async function payInstallmentSchedule(scheduleId: number) {
  return unwrap<unknown>(await api.post(`/installments/schedules/${scheduleId}/pay`));
}

export async function payoffInstallmentPlan(planId: number) {
  return unwrap<unknown>(await api.post(`/installments/plans/${planId}/payoff`));
}

// ---- Community Forum (/forum/*) ----

export interface ForumCategory {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
}

export interface ForumTopic {
  id: number;
  category_id?: number;
  title: string;
  body?: string | null;
  views?: number;
  reply_count?: number;
  created_at: string;
  author?: { first_name?: string; last_name?: string };
}

export interface ForumPost {
  id: number;
  topic_id: number;
  body: string;
  created_at: string;
  author?: { first_name?: string; last_name?: string };
}

export async function getForumCategories(): Promise<ForumCategory[]> {
  const data = unwrap<ForumCategory[]>(await api.get("/forum/categories"));
  return Array.isArray(data) ? data : [];
}

export async function getForumTopics(categoryId?: number): Promise<ForumTopic[]> {
  const res = await api.get("/forum/topics", {
    params: categoryId ? { categoryId } : undefined,
  });
  const data = unwrap<ForumTopic[] | { items?: ForumTopic[] }>(res);
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export async function getForumTopicDetail(topicId: number): Promise<ForumTopic | null> {
  return unwrap<ForumTopic | null>(await api.get(`/forum/topics/${topicId}`));
}

export async function getForumPosts(topicId: number): Promise<ForumPost[]> {
  const res = await api.get(`/forum/topics/${topicId}/posts`);
  const data = unwrap<ForumPost[] | { items?: ForumPost[] }>(res);
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export async function createForumTopic(input: {
  categoryId: number;
  title: string;
  body: string;
}): Promise<ForumTopic> {
  return unwrap<ForumTopic>(await api.post("/forum/topics", input));
}

export async function createForumPost(topicId: number, body: string): Promise<ForumPost> {
  return unwrap<ForumPost>(await api.post(`/forum/topics/${topicId}/posts`, { body }));
}

// ---- Voice concierge (/services/voice, session 35 WebRTC dialer) ----
// REST lifecycle is the contract's spine; the SDP/ICE relay doubles as the
// socket-free fallback (the socket path lives in lib/voiceSignaling.ts).

export interface VoiceCallLog {
  id: number;
  caller_id: number;
  callee_id: number;
  status: string;
  started_at: string;
  ended_at: string | null;
}

export interface VoiceCallSignal {
  callId: number;
  description?: unknown;
  candidate?: unknown;
  from?: number;
}

export async function listVoiceCalls(): Promise<VoiceCallLog[]> {
  const res = await api.get("/voice/calls");
  const data = unwrap<VoiceCallLog[] | { items?: VoiceCallLog[] }>(res);
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export async function initiateVoiceCall(calleeUserId: number): Promise<VoiceCallLog> {
  return unwrap<VoiceCallLog>(await api.post("/voice/calls", { calleeUserId }));
}

export async function acceptVoiceCall(callId: number) {
  return unwrap<unknown>(await api.post(`/voice/calls/${callId}/accept`));
}

export async function rejectVoiceCall(callId: number) {
  return unwrap<unknown>(await api.post(`/voice/calls/${callId}/reject`));
}

export async function endVoiceCall(callId: number) {
  return unwrap<unknown>(await api.post(`/voice/calls/${callId}/end`));
}

/** Relay SDP offer/answer or an ICE candidate to the peer (REST fallback). */
export async function relayVoiceSignal(
  callId: number,
  kind: "offer" | "answer" | "ice",
  payload?: Record<string, unknown>,
) {
  const body =
    payload === undefined
      ? {}
      : kind === "ice"
        ? { candidate: payload }
        : { description: payload };
  return unwrap<unknown>(await api.post(`/voice/calls/${callId}/${kind}`, body));
}

// ---- Communities (/communities/:id) ----

export interface CommunityMember {
  user_id: number;
  role: string;
}

export interface CommunityPost {
  id: number;
  author_id: number;
  body: string;
  created_at: string;
  is_pinned?: boolean;
}

export async function getCommunityMembers(communityId: number): Promise<CommunityMember[]> {
  const res = await api.get(`/communities/${communityId}/members`);
  const data = unwrap<CommunityMember[] | { items?: CommunityMember[] }>(res);
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export async function getCommunityPosts(communityId: number): Promise<CommunityPost[]> {
  const res = await api.get(`/communities/${communityId}/posts`);
  const data = unwrap<CommunityPost[] | { items?: CommunityPost[] }>(res);
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export async function joinCommunity(communityId: number) {
  return unwrap<unknown>(await api.post(`/communities/${communityId}/join`));
}

export async function createCommunityPost(communityId: number, body: string): Promise<CommunityPost> {
  return unwrap<CommunityPost>(await api.post(`/communities/${communityId}/posts`, { body }));
}

// ---- Telegram / WhatsApp checkout (/checkout/tg, /checkout/wa) ----
// The bot creates the order(s) in the chat and hands the customer a 15-minute
// payment link; this resume call completes that checkout on the WMPC account
// linked to the channel identity (same endpoint the web pages use).

export type BotCheckoutChannel = "tg" | "wa";

export interface BotCheckoutResult {
  [key: string]: unknown;
}

export async function resumeBotCheckout(
  channel: BotCheckoutChannel,
  channelId: string,
): Promise<BotCheckoutResult> {
  const endpoint = channel === "wa" ? "/whatsapp/checkout/resume" : "/telegram/checkout/resume";
  const body = channel === "wa" ? { waId: channelId } : { telegramUserId: channelId };
  return unwrap<BotCheckoutResult>(await api.post(endpoint, body));
}
