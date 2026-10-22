import { compareCursors } from "../src/realtime/events";

describe("durable realtime cursors", () => {
  it("compares numeric cursor strings without lossy Number conversion", () => {
    expect(compareCursors("9", "10")).toBeLessThan(0);
    expect(compareCursors("9007199254740994", "9007199254740993")).toBeGreaterThan(0);
  });

  it("treats leading zeroes as equivalent and supports persisted zero", () => {
    expect(compareCursors("00042", "42")).toBe(0);
    expect(compareCursors("0", "1")).toBeLessThan(0);
  });
});
