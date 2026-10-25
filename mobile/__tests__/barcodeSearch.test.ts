/**
 * Unified search, modes 2 + 4 — the mobile SERVICE contract.
 *
 * These are the wire shapes the app depends on, pinned so mobile talks to the
 * same endpoints as web: `POST /search/barcode` for a scanned/typed code,
 * `POST /search/barcode/decode` (multipart field `image`) for a photo,
 * `GET /search/capabilities` for honest mode availability, and the grouped
 * `results` payload `POST /search/voice` now returns.
 */
import {
  decodeBarcodeImage,
  getSearchCapabilities,
  searchByBarcode,
  searchByVoice,
} from "../src/services/catalog.service";

const mockPost = jest.fn();
const mockGet = jest.fn();

jest.mock("../src/api/client", () => {
  const actual = jest.requireActual("../src/api/client");
  const mockClient = {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  };
  // `getData`/`postData` close over the REAL axios instance inside client.ts, so
  // replacing only the module's default export would leave them hitting the
  // network. Re-provide the two helpers against the mock client and keep the
  // real error/unwrap helpers, so every path under test is observable.
  return {
    ...actual,
    __esModule: true,
    default: mockClient,
    getData: async (url: string, config?: unknown) =>
      actual.unwrap(await mockGet(url, config)),
    postData: async (url: string, body?: unknown) =>
      actual.unwrap(await mockPost(url, body)),
  };
});

/** The lookup result the backend returns for a code it matched. */
const FOUND_LOOKUP = {
  code: "5901234123457",
  scannedValue: "5901234123457",
  format: "EAN_13",
  matchedBy: "barcode",
  found: true,
  product: {
    id: 4242,
    name: "Ankara Two-Piece Set",
    price: "24500",
    currency: "NGN",
    product_type: "PHYSICAL",
    url: "/products/4242",
    vendor: { id: 7, name: "Windels Fabrics", is_verified: true },
  },
  additionalMatches: [],
  alternatives: [],
  qr: null,
  message: "Matched a barcode registered to a published listing.",
};

const NOT_FOUND_LOOKUP = {
  code: "2000000000015",
  scannedValue: "2000000000015",
  format: "EAN_13",
  matchedBy: null,
  found: false,
  product: null,
  additionalMatches: [],
  alternatives: [
    { id: 55, name: "Adire Scarf", price: 8500, currency: "NGN", url: "/products/55", vendor: null },
  ],
  qr: null,
  message: "No published listing carries that code. The closest matches are below.",
};

beforeEach(() => {
  mockPost.mockReset();
  mockGet.mockReset();
});

describe("barcode/QR service contract", () => {
  it("looks a code up on POST /search/barcode and returns the real result", async () => {
    mockPost.mockResolvedValue({ data: { data: FOUND_LOOKUP } });
    await expect(searchByBarcode("5901234123457")).resolves.toEqual(FOUND_LOOKUP);
    expect(mockPost).toHaveBeenCalledWith("/search/barcode", {
      code: "5901234123457",
    });
  });

  it("sends format and an alternative query so an unknown code still searches", async () => {
    mockPost.mockResolvedValue({ data: { data: NOT_FOUND_LOOKUP } });
    await searchByBarcode("WMPC-SKU-0042", {
      format: "CODE_128",
      alternativeQuery: "WMPC-SKU-0042",
    });
    expect(mockPost).toHaveBeenCalledWith("/search/barcode", {
      code: "WMPC-SKU-0042",
      format: "CODE_128",
      alternativeQuery: "WMPC-SKU-0042",
    });
  });

  it("decodes a photo server-side using the multipart field name `image`", async () => {
    mockPost.mockResolvedValue({
      data: { data: { codes: [], decoded: false, engine: "zxing-wasm", lookup: null } },
    });
    await decodeBarcodeImage("file:///tmp/scan.jpg", "scan.jpg", "image/jpeg");
    const [url, form] = mockPost.mock.calls[0];
    expect(url).toBe("/search/barcode/decode");
    expect(form).toBeInstanceOf(FormData);
  });

  it("throws instead of returning an empty list when the decode endpoint has no payload", async () => {
    mockPost.mockResolvedValue({ data: {} });
    await expect(decodeBarcodeImage("file:///tmp/scan.jpg")).rejects.toThrow();
  });

  it("reads the real mode availability from GET /search/capabilities", async () => {
    const capabilities = {
      modes: [
        {
          id: "barcode",
          label: "Barcode & QR",
          engine: "zxing-wasm",
          available: true,
          status: "available",
          privacy: "decoded on the server",
        },
      ],
      relevance: { provider: "postgres", ok: true },
      index: {
        visual: { indexedProducts: 0, activeProducts: 12, coverage: 0 },
        indexingDelaySeconds: 30,
      },
      ai: { runtimeAvailable: true, provider: "openai", model: "gpt-4o-mini", grounded: true },
      retention: {
        uploadedImages: "not stored",
        voiceAudio: "not stored",
        searchQueries: "30 days",
        assistantHistoryDays: 90,
      },
    };
    mockGet.mockResolvedValue({ data: { data: capabilities } });
    await expect(getSearchCapabilities()).resolves.toEqual(capabilities);
    expect(mockGet).toHaveBeenCalledWith("/search/capabilities", undefined);
  });

  it("returns null when the capability probe fails rather than claiming modes work", async () => {
    mockGet.mockRejectedValue(new Error("offline"));
    await expect(getSearchCapabilities()).resolves.toBeNull();
  });
});

describe("voice search response shape", () => {
  it("flattens the unified voice payload (results.products + results.services)", async () => {
    mockPost.mockResolvedValue({
      data: {
        data: {
          transcript: { text: "red ankara", provider: "web-speech" },
          results: {
            products: [{ id: 1, product_type: "PHYSICAL" }],
            services: [{ id: 2, product_type: "SERVICE" }],
            vendors: [],
            meta: { total: 2 },
          },
        },
      },
    });
    await expect(searchByVoice("base64", "en-NG")).resolves.toEqual({
      text: "red ankara",
      products: [
        { id: 1, product_type: "PHYSICAL" },
        { id: 2, product_type: "SERVICE" },
      ],
    });
  });

  it("still understands the legacy array-shaped voice results", async () => {
    mockPost.mockResolvedValue({
      data: { data: { transcript: { text: "shoes" }, results: [{ id: 3 }] } },
    });
    await expect(searchByVoice("base64")).resolves.toEqual({
      text: "shoes",
      products: [{ id: 3 }],
    });
  });

  it("reports an empty transcript honestly instead of inventing products", async () => {
    mockPost.mockResolvedValue({
      data: {
        data: {
          transcript: { text: "" },
          results: { products: [], services: [], vendors: [], meta: { total: 0 } },
        },
      },
    });
    await expect(searchByVoice("base64")).resolves.toEqual({ text: "", products: [] });
  });
});
