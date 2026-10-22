import { shouldSuppressGlobalAiAssistant } from "../src/ai/GlobalAiAssistant";

describe("AI assistant transaction-route positioning", () => {
  it("suppresses the launcher on cart, checkout and the assistant's own screens", () => {
    expect(shouldSuppressGlobalAiAssistant("Cart")).toBe(true);
    expect(shouldSuppressGlobalAiAssistant("Checkout")).toBe(true);
    expect(shouldSuppressGlobalAiAssistant("Assistant")).toBe(true);
    expect(shouldSuppressGlobalAiAssistant("AssistantTab")).toBe(true);
    expect(shouldSuppressGlobalAiAssistant("Home")).toBe(false);
    expect(shouldSuppressGlobalAiAssistant("Product")).toBe(false);
    expect(shouldSuppressGlobalAiAssistant(undefined)).toBe(false);
  });
});
