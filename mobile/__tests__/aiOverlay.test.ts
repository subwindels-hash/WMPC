import { shouldSuppressGlobalAiAssistant } from "../src/ai/GlobalAiAssistant";

describe("AI assistant transaction-route positioning", () => {
  it("suppresses the launcher only on cart and checkout routes", () => {
    expect(shouldSuppressGlobalAiAssistant("Cart")).toBe(true);
    expect(shouldSuppressGlobalAiAssistant("Checkout")).toBe(true);
    expect(shouldSuppressGlobalAiAssistant("Home")).toBe(false);
    expect(shouldSuppressGlobalAiAssistant("Product")).toBe(false);
    expect(shouldSuppressGlobalAiAssistant(undefined)).toBe(false);
  });
});
