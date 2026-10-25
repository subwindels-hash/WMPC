/**
 * Unified search, mode 4 — the barcode / QR SHEET on mobile.
 *
 * Behaviour this pins (the "never fake it" rules for a scanner):
 *   • an unavailable on-device scanner says so and leaves the two fallbacks
 *     that work everywhere enabled;
 *   • a denied camera permission is reported with those same fallbacks;
 *   • a matched code hands the REAL listing to the caller;
 *   • an unknown code shows the backend's not-found message plus only the
 *     alternatives the backend returned — never an invented product;
 *   • an external QR URL is never offered as a navigation target;
 *   • a backend failure is shown as a failure, not as an empty success.
 *
 * The service layer is mocked here on purpose: the wire contract is pinned in
 * `barcodeSearch.test.ts`. Mocking the whole module also guarantees no test can
 * reach a real HTTP client.
 */
import React from "react";
import TestRenderer, { act } from "react-test-renderer";

const mockSearchByBarcode = jest.fn();
const mockDecodeBarcodeImage = jest.fn();
const mockRequestCameraPermissions = jest.fn();
const mockRequestLibraryPermissions = jest.fn();
const mockLaunchCamera = jest.fn();
const mockLaunchLibrary = jest.fn();

jest.mock("../src/services/catalog.service", () => ({
  searchByBarcode: (...args: unknown[]) => mockSearchByBarcode(...args),
  decodeBarcodeImage: (...args: unknown[]) => mockDecodeBarcodeImage(...args),
}));

jest.mock("../src/api/client", () => {
  const actual = jest.requireActual("../src/api/client");
  return { ...actual, __esModule: true, default: { get: jest.fn(), post: jest.fn() } };
});

jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Images: "Images" },
  requestCameraPermissionsAsync: (...args: unknown[]) => mockRequestCameraPermissions(...args),
  requestMediaLibraryPermissionsAsync: (...args: unknown[]) => mockRequestLibraryPermissions(...args),
  launchCameraAsync: (...args: unknown[]) => mockLaunchCamera(...args),
  launchImageLibraryAsync: (...args: unknown[]) => mockLaunchLibrary(...args),
}));

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

// Imported below the `jest.mock` calls on purpose: babel-jest hoists the mocks,
// and this ordering keeps the module registry deterministic for the reader.
// eslint-disable-next-line import/first
import { BarcodeScanSheet } from "../src/components/catalog/BarcodeScanSheet";

type FakeScanner = NonNullable<typeof globalThis.__WMPC_BARCODE_SCANNER__>;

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

const EXTERNAL_QR_LOOKUP = {
  code: "https://example.test/promo",
  scannedValue: "https://example.test/promo",
  format: "QR_CODE",
  matchedBy: "qr-text",
  found: false,
  product: null,
  additionalMatches: [],
  alternatives: [],
  qr: {
    kind: "URL",
    action: "NONE",
    warning: "WMPC does not open links it cannot verify.",
    text: "https://example.test/promo",
  },
  message: "That QR code holds an external link, not a WMPC listing.",
};

function texts(tree: TestRenderer.ReactTestRenderer): string[] {
  const out: string[] = [];
  const walk = (node: TestRenderer.ReactTestInstance | string) => {
    if (typeof node === "string") {
      out.push(node);
      return;
    }
    for (const child of node.children) {
      if (typeof child === "string") out.push(child);
      else walk(child);
    }
  };
  walk(tree.root);
  return out;
}

function byLabel(tree: TestRenderer.ReactTestRenderer, label: string) {
  return tree.root.find(
    (node) => typeof node.type !== "string" && node.props?.accessibilityLabel === label,
  );
}

/** Drain pending microtasks + React state updates inside `act`. */
async function flush(times = 4) {
  for (let i = 0; i < times; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function press(tree: TestRenderer.ReactTestRenderer, label: string) {
  const target = byLabel(tree, label);
  await act(async () => {
    target.props.onPress();
  });
  // Handlers kick off awaited service calls; drain them before asserting.
  await flush();
}

function changeText(tree: TestRenderer.ReactTestRenderer, label: string, value: string) {
  act(() => {
    byLabel(tree, label).props.onChangeText(value);
  });
}

let trees: TestRenderer.ReactTestRenderer[] = [];

function renderSheet(overrides: Partial<React.ComponentProps<typeof BarcodeScanSheet>> = {}) {
  const onProduct = jest.fn();
  const onSearchText = jest.fn();
  const onClose = jest.fn();
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(
      <BarcodeScanSheet
        visible
        onClose={onClose}
        onProduct={onProduct}
        onSearchText={onSearchText}
        {...overrides}
      />,
    );
  });
  trees.push(tree);
  return { tree, onProduct, onSearchText, onClose };
}

beforeEach(() => {
  mockSearchByBarcode.mockReset();
  mockDecodeBarcodeImage.mockReset();
  mockRequestCameraPermissions.mockReset();
  mockRequestLibraryPermissions.mockReset();
  mockLaunchCamera.mockReset();
  mockLaunchLibrary.mockReset();
  // Default: no on-device scanner module (the Expo Go / web / Jest reality).
  // The sheet must degrade to "unavailable", never crash the search screen.
  globalThis.__WMPC_BARCODE_SCANNER__ = null;
});

afterEach(() => {
  act(() => {
    trees.forEach((tree) => tree.unmount());
  });
  trees = [];
  delete globalThis.__WMPC_BARCODE_SCANNER__;
});

describe("BarcodeScanSheet — availability", () => {
  it("tells the truth when the on-device scanner is unavailable", () => {
    const { tree } = renderSheet();
    // The camera button is disabled without the native module…
    expect(byLabel(tree, "Scan with camera").props.disabled).toBe(true);
    expect(texts(tree).join(" ")).toContain(
      "On-device scanning is unavailable in this build",
    );
    // …but the two fallbacks that work everywhere stay enabled.
    expect(byLabel(tree, "Photograph a barcode").props.disabled).toBeFalsy();
    expect(byLabel(tree, "Upload a barcode photo").props.disabled).toBeFalsy();
    expect(byLabel(tree, "Look up this code")).toBeTruthy();
  });

  it("reports a denied camera permission with the fallbacks, and never scans", async () => {
    globalThis.__WMPC_BARCODE_SCANNER__ = {
      BarCodeScanner: (() => null) as never,
      requestPermissionsAsync: jest.fn(async () => ({ granted: false })),
      getPermissionsAsync: jest.fn(async () => ({ granted: false })),
    } as FakeScanner;
    const { tree } = renderSheet();
    await press(tree, "Scan with camera");
    const body = texts(tree).join(" ");
    expect(body).toContain("WMPC needs camera access to scan barcodes");
    expect(body).toContain("upload a photo / type the code instead");
    expect(mockSearchByBarcode).not.toHaveBeenCalled();
  });

  it("reports a denied camera-roll permission instead of a silent no-op", async () => {
    mockRequestLibraryPermissions.mockResolvedValue({ granted: false });
    const { tree } = renderSheet();
    await press(tree, "Upload a barcode photo");
    expect(texts(tree).join(" ")).toContain(
      "Camera roll access is needed to upload a barcode photo",
    );
    expect(mockDecodeBarcodeImage).not.toHaveBeenCalled();
  });
});

describe("BarcodeScanSheet — lookup results", () => {
  it("looks up a typed code and hands the real listing back to the caller", async () => {
    mockSearchByBarcode.mockResolvedValue(FOUND_LOOKUP);
    const { tree, onProduct, onClose } = renderSheet();

    changeText(tree, "Barcode, SKU or QR text", "5901234123457");
    await press(tree, "Look up this code");

    expect(mockSearchByBarcode).toHaveBeenCalledWith("5901234123457", {
      alternativeQuery: "5901234123457",
    });
    const body = texts(tree).join(" ");
    expect(body).toContain("Matched by barcode");
    expect(body).toContain("Ankara Two-Piece Set");
    expect(body).toContain("Windels Fabrics");
    expect(body).toContain("Verified");

    await press(tree, "Open Ankara Two-Piece Set");
    expect(onProduct).toHaveBeenCalledWith(FOUND_LOOKUP.product);
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the backend's not-found message and only its real alternatives", async () => {
    mockSearchByBarcode.mockResolvedValue(NOT_FOUND_LOOKUP);
    const { tree, onProduct } = renderSheet();

    changeText(tree, "Barcode, SKU or QR text", "2000000000015");
    await press(tree, "Look up this code");

    const body = texts(tree).join(" ");
    expect(body).toContain("No matching listing");
    expect(body).toContain("No published listing carries that code");
    expect(body).toContain("WMPC does not invent a product");
    expect(body).toContain("Adire Scarf");

    await press(tree, "Open Adire Scarf");
    expect(onProduct).toHaveBeenCalledWith(NOT_FOUND_LOOKUP.alternatives[0]);
  });

  it("never offers navigation for an external QR link", async () => {
    mockSearchByBarcode.mockResolvedValue(EXTERNAL_QR_LOOKUP);
    const { tree, onSearchText, onProduct } = renderSheet();

    changeText(tree, "Barcode, SKU or QR text", "https://example.test/promo");
    await press(tree, "Look up this code");

    const body = texts(tree).join(" ");
    expect(body).toContain("WMPC does not open links it cannot verify");
    expect(body).toContain("never opens an unknown QR link automatically");
    // No "Open the WMPC page" button exists when the server says action NONE.
    expect(() => byLabel(tree, "Open the WMPC page")).toThrow();
    expect(onSearchText).not.toHaveBeenCalled();
    expect(onProduct).not.toHaveBeenCalled();
  });

  it("surfaces a backend failure as an error, never as an empty success", async () => {
    mockSearchByBarcode.mockRejectedValue({
      response: {
        status: 503,
        data: { error: { message: "Barcode decoding is not configured on this server" } },
      },
    });
    const { tree, onProduct } = renderSheet();
    changeText(tree, "Barcode, SKU or QR text", "5901234123457");
    await press(tree, "Look up this code");
    expect(texts(tree).join(" ")).toContain(
      "Barcode decoding is not configured on this server",
    );
    expect(onProduct).not.toHaveBeenCalled();
  });
});

describe("BarcodeScanSheet — photo decode", () => {
  it("says no code was found in a photo when the decoder found nothing", async () => {
    mockRequestLibraryPermissions.mockResolvedValue({ granted: true });
    mockLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///tmp/nocode.jpg", fileName: "nocode.jpg", mimeType: "image/jpeg" }],
    });
    mockDecodeBarcodeImage.mockResolvedValue({
      codes: [],
      decoded: false,
      engine: "zxing-wasm",
      lookup: null,
    });
    const { tree } = renderSheet();
    await press(tree, "Upload a barcode photo");
    expect(texts(tree).join(" ")).toContain("No barcode or QR code was found in that photo");
  });

  it("renders the lookup result decoded from an uploaded photo", async () => {
    mockRequestLibraryPermissions.mockResolvedValue({ granted: true });
    mockLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///tmp/scan.jpg", fileName: "scan.jpg", mimeType: "image/jpeg" }],
    });
    mockDecodeBarcodeImage.mockResolvedValue({
      codes: [{ text: "5901234123457", format: "EAN_13" }],
      decoded: true,
      engine: "zxing-wasm",
      lookup: FOUND_LOOKUP,
    });
    const { tree, onProduct } = renderSheet();
    await press(tree, "Upload a barcode photo");
    expect(mockDecodeBarcodeImage).toHaveBeenCalledWith(
      "file:///tmp/scan.jpg",
      "scan.jpg",
      "image/jpeg",
    );
    expect(texts(tree).join(" ")).toContain("Ankara Two-Piece Set");
    await press(tree, "Open Ankara Two-Piece Set");
    expect(onProduct).toHaveBeenCalledWith(FOUND_LOOKUP.product);
  });

  it("decodes a photo handed in by the caller as soon as the sheet opens", async () => {
    mockDecodeBarcodeImage.mockResolvedValue({
      codes: [],
      decoded: true,
      engine: "zxing-wasm",
      lookup: FOUND_LOOKUP,
    });
    const { tree } = renderSheet({ initialPhotoUri: "file:///tmp/picked.jpg" });
    await flush();
    expect(mockDecodeBarcodeImage).toHaveBeenCalledWith(
      "file:///tmp/picked.jpg",
      "barcode.jpg",
      "image/jpeg",
    );
    expect(texts(tree).join(" ")).toContain("Ankara Two-Piece Set");
  });

  it("reports a decode failure as a failure", async () => {
    mockRequestLibraryPermissions.mockResolvedValue({ granted: true });
    mockLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///tmp/bad.jpg" }],
    });
    mockDecodeBarcodeImage.mockRejectedValue({
      response: { status: 415, data: { error: { message: "That file is not a supported image" } } },
    });
    const { tree } = renderSheet();
    await press(tree, "Upload a barcode photo");
    expect(texts(tree).join(" ")).toContain("That file is not a supported image");
  });

  it("does nothing but stay usable when the shopper cancels the picker", async () => {
    mockRequestLibraryPermissions.mockResolvedValue({ granted: true });
    mockLaunchLibrary.mockResolvedValue({ canceled: true, assets: [] });
    const { tree } = renderSheet();
    await press(tree, "Upload a barcode photo");
    expect(mockDecodeBarcodeImage).not.toHaveBeenCalled();
    expect(texts(tree).join(" ")).toContain("Scan with camera");
  });
});
