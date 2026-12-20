import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Text } from "react-native";
import api from "../src/api/client";
import * as storage from "../src/api/storage";
import {
  assistantTurn,
  resolveMobileAssistantRoute,
  type AssistantTurn,
} from "../src/services/assistant.service";
import { AssistantScreen } from "../src/screens/assistant/AssistantScreen";
import { ToastProvider } from "../src/components/feedback/Toast";


describe("Mobile assistant website content discovery & canonical route mapping", () => {
  afterEach(() => jest.restoreAllMocks());

  it("maps canonical WMPC website paths to typed mobile stack screens and rejects /api/ or external URLs", () => {
    expect(resolveMobileAssistantRoute("/blog/how-to-verify-vendors", "How to Verify")).toEqual({
      screen: "BlogPost",
      params: { slug: "how-to-verify-vendors", title: "How to Verify" },
    });
    expect(resolveMobileAssistantRoute("/blog")).toEqual({
      screen: "Blog",
      params: undefined,
    });
    expect(resolveMobileAssistantRoute("/help/buying-on-wmpc", "Buying Guide")).toEqual({
      screen: "HelpArticle",
      params: { slug: "buying-on-wmpc", title: "Buying Guide" },
    });
    expect(resolveMobileAssistantRoute("/faq")).toEqual({
      screen: "FAQ",
      params: undefined,
    });
    expect(resolveMobileAssistantRoute("/returns")).toEqual({
      screen: "Info",
      params: { page: "returns" },
    });
    expect(resolveMobileAssistantRoute("/privacy")).toEqual({
      screen: "Info",
      params: { page: "privacy" },
    });
    expect(resolveMobileAssistantRoute("/categories")).toEqual({
      screen: "Categories",
      params: undefined,
    });
    expect(resolveMobileAssistantRoute("/products?categoryId=12", "Laptops")).toEqual({
      screen: "ProductList",
      params: {
        title: "Laptops",
        q: undefined,
        categoryId: 12,
        categoryName: "Laptops",
      },
    });
    expect(resolveMobileAssistantRoute("/services?category=home-repairs")).toEqual({
      screen: "ServiceCategory",
      params: { slug: "home-repairs" },
    });
    expect(resolveMobileAssistantRoute("/vendor/register")).toEqual({
      screen: "Register",
      params: { role: "VENDOR" },
    });

    // Security invariants: reject raw API routes, protocol-relative, and external URLs
    expect(resolveMobileAssistantRoute("/api/v1/admin/config")).toBeNull();
    expect(resolveMobileAssistantRoute("//evil.example/phish")).toBeNull();
    expect(resolveMobileAssistantRoute("https://evil.example/phish")).toBeNull();
  });

  it("forwards multi-turn history and context on anonymous public assistant turns", async () => {
    jest.spyOn(storage, "getAccessToken").mockResolvedValue(null);
    const post = jest.spyOn(api, "post").mockResolvedValue({
      data: {
        data: {
          sessionId: null,
          messageId: null,
          answer: "Summary of the post.",
          intent: "website_discovery",
          websiteIntent: "summarize_content",
          permission: "READ",
          groups: { products: [], services: [], providers: [], bookings: [], content: [] },
          contentResults: [],
          actions: [],
          requiresConfirmation: false,
          pendingApproval: false,
          fallbackSearch: { query: "Summarize", url: "/search?q=Summarize" },
          grounding: { source: "website_discovery", counts: {}, toolCalls: ["website.discover"] },
          runtime: { available: false, provider: "LOCAL", model: "none" },
        },
      },
    } as never);

    await assistantTurn({
      message: "Summarize that post",
      history: [
        { role: "user", text: "Show me the latest blog posts" },
        { role: "assistant", text: "1. How to Verify Vendors (/blog/how-to-verify-vendors)" },
      ],
      context: { screen: "SEARCH", query: "Summarize that post" },
    });

    expect(post).toHaveBeenCalledWith(
      "/ai/assistant/public/turn",
      {
        message: "Summarize that post",
        history: [
          { role: "user", text: "Show me the latest blog posts" },
          { role: "assistant", text: "1. How to Verify Vendors (/blog/how-to-verify-vendors)" },
        ],
        context: { screen: "SEARCH", query: "Summarize that post" },
      },
      undefined,
    );
  });

  it("renders structured website content cards in AssistantScreen and navigates on press while hiding /api/ URLs", async () => {
    jest.spyOn(storage, "getAccessToken").mockResolvedValue(null);
    const mockTurn: AssistantTurn = {
      sessionId: null,
      messageId: null,
      answer: "Here are the matching WMPC pages and blog posts:",
      intent: "website_discovery",
      websiteIntent: "find_post",
      permission: "READ",
      contentResults: [
        {
          title: "How to Verify Vendors Before Checkout",
          contentType: "post",
          description: "Check verified badges, escrow coverage, and delivery ratings.",
          url: "/blog/how-to-verify-vendors",
          publishedAt: "2026-10-28T09:00:00.000Z",
          category: "Buyer Guides",
          author: "WMPC Editorial",
          subcategories: [{ title: "Returns Policy", url: "/returns" }],
        },
        {
          title: "Internal Admin Endpoint",
          contentType: "link",
          description: "Must never render",
          url: "/api/v1/admin/secret",
        },
      ],
      groups: {
        products: [],
        services: [],
        providers: [],
        bookings: [],
      },
      actions: [
        {
          type: "OPEN_ROUTE",
          label: "Open Refund Policy",
          permission: "READ",
          requiresConfirmation: false,
          url: "/returns",
        },
      ],
      requiresConfirmation: false,
      pendingApproval: false,
      fallbackSearch: { query: "blog", url: "/search?q=blog" },
      grounding: { source: "website_discovery", counts: { content: 1 }, toolCalls: ["website.discover"] },
      runtime: { available: false, provider: "LOCAL", model: "none" },
    };

    jest.spyOn(api, "post").mockResolvedValue({ data: { data: mockTurn } } as never);
    const navigate = jest.fn();

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <ToastProvider>
          <AssistantScreen
            embedded
            navigation={{ navigate, canGoBack: () => false, goBack: jest.fn() } as never}
            route={{ key: "Assistant-1", name: "Assistant", params: { initialQuery: "Show me the latest blog posts" } } as never}
          />
        </ToastProvider>,
      );
    });

    const renderedText = tree.root
      .findAllByType(Text)
      .map((node) => (Array.isArray(node.props.children) ? node.props.children.join("") : String(node.props.children ?? "")))
      .join(" ");

    expect(renderedText).toContain("How to Verify Vendors Before Checkout");
    expect(renderedText).toContain("Blog Post");
    expect(renderedText).not.toContain("Internal Admin Endpoint");

    // RN 0.88 memoizes Pressable, so `findAllByType(Pressable)` no longer
    // traverses it in react-test-renderer 19 — locate the labelled press target
    // by props, which is what the shopper's assistive technology sees too.
    const openCardBtn = tree.root
      .findAll(
        (node) =>
          node.props?.accessibilityLabel === "Open How to Verify Vendors Before Checkout" &&
          typeof node.props?.onPress === "function",
      )[0];
    expect(openCardBtn).toBeDefined();

    await act(async () => {
      openCardBtn!.props.onPress();
    });

    expect(navigate).toHaveBeenCalledWith("BlogPost", {
      slug: "how-to-verify-vendors",
      title: "How to Verify Vendors Before Checkout",
    });
  });
});
