import {
  FLAG_COUNTRIES,
  countryName,
  detectCountryCode,
} from "../src/lib/countryDetection";

describe("global visitor market presentation", () => {
  it("does not assume Nigeria when device country detection is unavailable", () => {
    expect(detectCountryCode(["en"], "Mars/Olympus", "")).toBe("");
    expect(detectCountryCode([], null, "")).toBe("");
    expect(countryName("")).toBe("Global");
  });

  it("keeps the country picker globally ordered instead of Nigeria-first", () => {
    const names = FLAG_COUNTRIES.map((country) => country.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(FLAG_COUNTRIES.some((country) => country.code === "NG")).toBe(true);
  });
});
