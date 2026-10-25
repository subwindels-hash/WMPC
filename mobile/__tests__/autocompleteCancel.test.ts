import api from "../src/api/client";
import { autocomplete } from "../src/services/catalog.service";

jest.mock("../src/api/client", () => {
  const get = jest.fn();
  return {
    __esModule: true,
    default: { get },
    // Mirror the real envelope-unwrapping helper used by autocomplete.
    getData: async (url: string, config?: unknown) =>
      (await get(url, config)).data.data,
  };
});

const getMock = api.get as jest.MockedFunction<typeof api.get>;

describe("mobile autocomplete cancellation", () => {
  beforeEach(() => getMock.mockReset());

  it("hits the shared autocomplete route and forwards an AbortSignal", async () => {
    getMock.mockResolvedValue({
      data: { data: { suggestions: [{ label: "wireless" }], vendors: [] } },
    } as never);
    const controller = new AbortController();

    const result = await autocomplete("wire", { signal: controller.signal });

    expect(result.suggestions).toEqual(["wireless"]);
    expect(getMock).toHaveBeenCalledWith("/search/autocomplete", {
      params: { q: "wire" },
      signal: controller.signal,
    });
  });

  it("works without a signal (optional backward-compatible call)", async () => {
    getMock.mockResolvedValue({
      data: { data: { suggestions: [], vendors: [] } },
    } as never);

    await expect(autocomplete("ab")).resolves.toEqual({
      vendors: [],
      suggestions: [],
    });
    const config = getMock.mock.calls[0][1];
    expect(config).toHaveProperty("signal", undefined);
  });
});
