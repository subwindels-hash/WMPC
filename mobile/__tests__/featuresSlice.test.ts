import { isFeatureEnabled } from "../src/store/featuresSlice";

describe("platform feature flags", () => {
  it("defaults to enabled when key missing", () => {
    expect(isFeatureEnabled({}, "search.image")).toBe(true);
  });

  it("respects boolean false", () => {
    expect(isFeatureEnabled({ "search.voice": false }, "search.voice")).toBe(
      false,
    );
  });

  it("respects status objects from Super Admin control plane", () => {
    expect(
      isFeatureEnabled({ streaming: { status: "DISABLED" } }, "streaming"),
    ).toBe(false);
    expect(
      isFeatureEnabled({ streaming: { status: "ENABLED" } }, "streaming"),
    ).toBe(true);
    expect(isFeatureEnabled({ wallet: { enabled: false } }, "wallet")).toBe(
      false,
    );
  });
});
