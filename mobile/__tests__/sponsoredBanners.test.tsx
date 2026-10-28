// Sponsored banners come from the real campaign source only.
// - getBanners: returns ok+filtered rows, or an explicit error (never a silent []).
// - SponsoredAdBanners: renders the rows it is given, nothing when empty.
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");
jest.mock("../src/api/client", () => ({
  __esModule: true,
  default: {},
  getData: jest.fn(),
}));

import { getData } from "../src/api/client";
import { getBanners, isRenderableBanner } from "../src/services/content.service";
import { SponsoredAdBanners } from "../src/components/home/sections/hero";
import { toSponsoredAds } from "../src/components/home/sections/sponsoredAds";

const mockedGetData = getData as jest.Mock;

const GOOD = {
  id: 7,
  title: "Campaign headline",
  image_url: "https://cdn.example.test/banner.jpg",
  target_url: "https://shop.example.test/sale",
};

describe("isRenderableBanner", () => {
  it("accepts a complete http(s) campaign row", () => {
    expect(isRenderableBanner(GOOD)).toBe(true);
  });

  it.each([
    ["missing title", { ...GOOD, title: "   " }],
    ["javascript: target", { ...GOOD, target_url: "javascript:alert(1)" }],
    ["relative target", { ...GOOD, target_url: "/products" }],
    ["non-http image", { ...GOOD, image_url: "file:///etc/passwd" }],
    ["missing id", { ...GOOD, id: undefined }],
  ])("drops a row with %s", (_label, row) => {
    expect(isRenderableBanner(row as never)).toBe(false);
  });
});

describe("getBanners", () => {
  beforeEach(() => mockedGetData.mockReset());

  it("returns ok with only the renderable rows", async () => {
    mockedGetData.mockResolvedValueOnce([GOOD, { ...GOOD, id: 8, target_url: "javascript:x" }]);
    const result = await getBanners("STOREFRONT_TOP");
    expect(result).toEqual({ ok: true, banners: [GOOD] });
    expect(mockedGetData).toHaveBeenCalledWith("/monetization/banners", { params: { placement: "STOREFRONT_TOP" } });
  });

  it("accepts the { items } envelope", async () => {
    mockedGetData.mockResolvedValueOnce({ items: [GOOD] });
    expect(await getBanners()).toEqual({ ok: true, banners: [GOOD] });
  });

  it("returns ok with an empty list when no campaigns are live", async () => {
    mockedGetData.mockResolvedValueOnce([]);
    expect(await getBanners()).toEqual({ ok: true, banners: [] });
  });

  it("returns an explicit error (not an empty success) when the request fails", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockedGetData.mockRejectedValueOnce(new Error("Network Error"));
    const result = await getBanners();
    expect(result).toEqual({ ok: false, error: "Network Error" });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("SponsoredAdBanners rendering", () => {
  it("renders the campaign headlines and their image URIs", () => {
    const ads = toSponsoredAds([GOOD]);
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(<SponsoredAdBanners ads={ads} onOpen={jest.fn()} />);
    });
    const text = JSON.stringify(tree!.toJSON());
    expect(text).toContain("Campaign headline");
    // The image source is a prop on the element, not serialized text.
    const sources = tree!.root.findAll((n) => typeof n.props?.source === "object" && n.props?.source?.uri).map((n) => n.props.source.uri);
    expect(sources).toContain("https://cdn.example.test/banner.jpg");
    expect(text).toContain("SPONSORED");
  });

  it("renders nothing when there are no campaigns", () => {
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(<SponsoredAdBanners ads={[]} onOpen={jest.fn()} />);
    });
    expect(tree!.toJSON()).toBeNull();
  });
});
