import api from "../src/api/client";
import {
  acceptVoiceCall,
  createCommunityPost,
  getCommunityMembers,
  getCommunityPosts,
  initiateVoiceCall,
  joinCommunity,
  listVoiceCalls,
  relayVoiceSignal,
  rejectVoiceCall,
  resumeBotCheckout,
  endVoiceCall,
} from "../src/services/parity.service";

/**
 * Contract tests pinning the exact backend routes + payloads for the three
 * web-parity surfaces added in B9: voice concierge, communities, and the
 * Telegram/WhatsApp bot checkout resume. A route rename fails here instead
 * of silently breaking the mobile screens.
 */
describe("B9 parity surface API contracts", () => {
  afterEach(() => jest.restoreAllMocks());

  it("runs the voice call lifecycle on /voice/calls", async () => {
    const get = jest
      .spyOn(api, "get")
      .mockResolvedValue({ data: { data: [] } } as never);
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: { id: 5, status: "initiated" } } } as never);

    await listVoiceCalls();
    expect(get).toHaveBeenCalledWith("/voice/calls");

    await initiateVoiceCall(2);
    expect(post).toHaveBeenCalledWith("/voice/calls", { calleeUserId: 2 });

    await acceptVoiceCall(5);
    expect(post).toHaveBeenCalledWith("/voice/calls/5/accept");

    await rejectVoiceCall(5);
    expect(post).toHaveBeenCalledWith("/voice/calls/5/reject");

    await endVoiceCall(5);
    expect(post).toHaveBeenCalledWith("/voice/calls/5/end");
  });

  it("relays WebRTC descriptions and ICE candidates on /voice/calls/:id", async () => {
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: {} } } as never);

    await relayVoiceSignal(5, "offer", { type: "offer", sdp: "x" });
    expect(post).toHaveBeenCalledWith("/voice/calls/5/offer", {
      description: { type: "offer", sdp: "x" },
    });

    await relayVoiceSignal(5, "answer", { type: "answer", sdp: "y" });
    expect(post).toHaveBeenCalledWith("/voice/calls/5/answer", {
      description: { type: "answer", sdp: "y" },
    });

    await relayVoiceSignal(5, "ice", { candidate: "cand" });
    expect(post).toHaveBeenCalledWith("/voice/calls/5/ice", {
      candidate: { candidate: "cand" },
    });

    await relayVoiceSignal(5, "offer");
    expect(post).toHaveBeenCalledWith("/voice/calls/5/offer", {});
  });

  it("reads community members/posts and posts join + create on /communities/:id", async () => {
    const get = jest
      .spyOn(api, "get")
      .mockResolvedValue({ data: { data: [] } } as never);
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: {} } } as never);

    await getCommunityMembers(7);
    expect(get).toHaveBeenCalledWith("/communities/7/members");

    await getCommunityPosts(7);
    expect(get).toHaveBeenCalledWith("/communities/7/posts");

    await joinCommunity(7);
    expect(post).toHaveBeenCalledWith("/communities/7/join");

    await createCommunityPost(7, "hello");
    expect(post).toHaveBeenCalledWith("/communities/7/posts", { body: "hello" });
  });

  it("resumes bot checkout on the channel-identity endpoint", async () => {
    const post = jest
      .spyOn(api, "post")
      .mockResolvedValue({ data: { data: { status: "paid" } } } as never);

    await resumeBotCheckout("tg", "TG-42");
    expect(post).toHaveBeenCalledWith("/telegram/checkout/resume", {
      telegramUserId: "TG-42",
    });

    await resumeBotCheckout("wa", "WA-42");
    expect(post).toHaveBeenCalledWith("/whatsapp/checkout/resume", {
      waId: "WA-42",
    });
  });
});
