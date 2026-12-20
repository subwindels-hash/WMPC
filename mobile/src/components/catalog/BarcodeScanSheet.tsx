import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { colors, radius, shadows, spacing, typography } from "../../theme/tokens";
import { apiErrorMessage } from "../../api/client";
import {
  decodeBarcodeImage,
  searchByBarcode,
  type BarcodeLookupResult,
  type BarcodeProductMatch,
} from "../../services/catalog.service";

/**
 * Unified search, mode 4 — barcode / QR sheet.
 *
 * Three ways in, all resolved by the SAME backend lookup (`POST /search/barcode`):
 *   1. camera scan with the on-device scanner (expo-camera);
 *   2. a photo of a symbol, decoded server-side (`POST /search/barcode/decode`);
 *   3. typed digits, a vendor SKU, or pasted QR text.
 *
 * Honesty rules this sheet follows:
 *   • the camera is loaded lazily — `require` runs only when the shopper taps
 *     "Scan with camera", so a build without the native module (Expo Go, Jest,
 *     web) reports "unavailable" instead of crashing the search screen;
 *   • a denied camera permission says so and offers the two fallbacks;
 *   • an unknown code shows the backend's "Product not found" message plus the
 *     real alternatives it returned — never an invented product;
 *   • a QR payload is never opened automatically. An external URL is shown as
 *     text with the server's warning; only a WMPC link is offered as a button.
 */

/** expo-camera barcode type → the format name the WMPC API expects. */
const BARCODE_TYPE_TO_WMPC: Record<string, string> = {
  ean13: "EAN_13",
  ean8: "EAN_8",
  upc_a: "UPC_A",
  upc_e: "UPC_E",
  code128: "CODE_128",
  code39: "CODE_39",
  code93: "CODE_93",
  codabar: "CODE_128",
  itf14: "ITF",
  qr: "QR_CODE",
  datamatrix: "DATA_MATRIX",
  "data-matrix": "DATA_MATRIX",
  pdf417: "PDF_417",
  aztec: "AZTEC",
};

const SCANNER_TYPES = ["ean13", "ean8", "upc_a", "upc_e", "code128", "qr"];

type ScannerModule = {
  BarCodeScanner: React.ComponentType<{
    onBarCodeScanned?: (event: { type: string; data: string }) => void;
    barCodeTypes?: string[];
    torchMode?: "on" | "off";
    type?: string;
    style?: unknown;
  }>;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  getPermissionsAsync: () => Promise<{ granted: boolean }>;
  Constants?: { TorchMode?: { on: string; off: string } };
};

/**
 * Test seam. A test may assign a fake scanner module (or `null` to assert the
 * degraded path) and the sheet will use it instead of requiring the native one.
 * Runtime never sets it, so shipped behaviour is `require`-or-null.
 */
declare global {
  // eslint-disable-next-line no-var
  var __WMPC_BARCODE_SCANNER__: ScannerModule | null | undefined;
}

/**
 * Lazily load the on-device scanner.
 *
 * The `require` runs only when the shopper taps "Scan with camera", so a build
 * without the native module (Expo Go, web, Jest) reports "unavailable" instead
 * of crashing the search screen. Exported for tests; note that spying on the
 * export does not affect the in-module call site, which is why the global seam
 * above exists.
 */
export function loadBarcodeScannerModule(): ScannerModule | null {
  const injected = globalThis.__WMPC_BARCODE_SCANNER__;
  if (injected !== undefined) return injected;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return adaptCameraModule(require("expo-camera"));
  } catch {
    return null;
  }
}

/**
 * Adapt `expo-camera`'s CameraView to the scanner shape this sheet (and its
 * tests) drives: `barCodeTypes` → `barcodeScannerSettings.barcodeTypes`,
 * `torchMode` → `enableTorch`, `type` → `facing`, and a stable
 * `{ type, data }` scan event.
 */
function adaptCameraModule(mod: {
  CameraView: React.ComponentType<Record<string, unknown>>;
  requestCameraPermissionsAsync: () => Promise<{ granted: boolean }>;
  getCameraPermissionsAsync: () => Promise<{ granted: boolean }>;
}): ScannerModule {
  const Camera = mod.CameraView;
  const BarCodeScanner: React.ComponentType<{
    onBarCodeScanned?: (event: { type: string; data: string }) => void;
    barCodeTypes?: string[];
    torchMode?: "on" | "off";
    type?: string;
    style?: unknown;
  }> = ({ onBarCodeScanned, barCodeTypes, torchMode, type, style }) => (
    <Camera
      style={style}
      facing={type === "front" ? "front" : "back"}
      enableTorch={torchMode === "on"}
      barcodeScannerSettings={{ barcodeTypes: barCodeTypes ?? [] }}
      onBarcodeScanned={
        onBarCodeScanned
          ? (event: { type: string; data: string }) =>
              onBarCodeScanned({ type: event.type, data: event.data })
          : undefined
      }
    />
  );
  return {
    BarCodeScanner,
    requestPermissionsAsync: mod.requestCameraPermissionsAsync,
    getPermissionsAsync: mod.getCameraPermissionsAsync,
    Constants: { TorchMode: { on: "on", off: "off" } },
  };
}

type Phase = "idle" | "camera" | "looking-up" | "result" | "error";

export function BarcodeScanSheet({
  visible,
  onClose,
  onProduct,
  onSearchText,
  initialPhotoUri,
}: {
  visible: boolean;
  onClose: () => void;
  /** A real listing matched the code — the caller navigates to it. */
  onProduct: (match: BarcodeProductMatch) => void;
  /** The QR payload was plain text: search the catalogue with it instead. */
  onSearchText?: (text: string) => void;
  /**
   * A photo the caller already picked (e.g. the search screen's gallery
   * shortcut). When present the sheet decodes it immediately on open instead of
   * waiting for another tap.
   */
  initialPhotoUri?: string | null;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [lookup, setLookup] = useState<BarcodeLookupResult | null>(null);
  const [manual, setManual] = useState("");
  const [torchOn, setTorchOn] = useState(false);
  const [scannerReady, setScannerReady] = useState(false);
  const [handled, setHandled] = useState(false);
  const scanner = useState(() => loadBarcodeScannerModule())[0];

  const reset = useCallback(() => {
    setPhase("idle");
    setMessage(null);
    setLookup(null);
    setTorchOn(false);
    setHandled(false);
  }, []);

  useEffect(() => {
    if (visible) reset();
  }, [visible, reset]);

  async function openCamera() {
    if (!scanner) {
      setPhase("error");
      setMessage(
        "This build has no on-device barcode reader. Upload a photo of the code or type it — WMPC decodes both.",
      );
      return;
    }
    try {
      const permission = await scanner.requestPermissionsAsync();
      if (!permission.granted) {
        setPhase("error");
        setMessage(
          "WMPC needs camera access to scan barcodes. Allow the camera in your settings, or upload a photo / type the code instead.",
        );
        return;
      }
      setScannerReady(true);
      setPhase("camera");
      setMessage(null);
    } catch (error) {
      setPhase("error");
      setMessage(apiErrorMessage(error, "The camera could not be started"));
    }
  }

  const runLookup = useCallback(
    async (code: string, format?: string) => {
      const value = code.trim();
      if (!value) return;
      setPhase("looking-up");
      setMessage(null);
      setLookup(null);
      try {
        const result = await searchByBarcode(value, {
          ...(format ? { format } : {}),
          alternativeQuery: value,
        });
        setLookup(result);
        setPhase("result");
      } catch (error) {
        setPhase("error");
        setMessage(apiErrorMessage(error, "The barcode lookup failed"));
      }
    },
    [],
  );

  function onScanned(event: { type: string; data: string }) {
    // The scanner fires continuously; take the first read and stop the camera.
    if (handled) return;
    setHandled(true);
    setScannerReady(false);
    const value = String(event.data ?? "").trim();
    if (!value) {
      setHandled(false);
      return;
    }
    void runLookup(value, BARCODE_TYPE_TO_WMPC[event.type] ?? undefined);
  }

  /** Decode a photo the caller already has (server-side zxing-wasm). */
  const decodeUri = useCallback(async (
    uri: string,
    fileName = "barcode.jpg",
    mimeType = "image/jpeg",
  ) => {
    setPhase("looking-up");
    setMessage(null);
    setLookup(null);
    try {
      const decoded = await decodeBarcodeImage(uri, fileName, mimeType);
      if (decoded.lookup) {
        setLookup(decoded.lookup);
        setPhase("result");
        return;
      }
      setPhase("error");
      setMessage(
        decoded.message ??
          (decoded.codes.length
            ? "WMPC read a code but could not resolve it. Try typing it."
            : "No barcode or QR code was found in that photo. Try a closer, well-lit shot, or type the code."),
      );
    } catch (error) {
      setPhase("error");
      setMessage(apiErrorMessage(error, "WMPC could not read that photo"));
    }
  }, []);

  // A photo handed in by the caller is decoded as soon as the sheet opens.
  useEffect(() => {
    if (visible && initialPhotoUri) void decodeUri(initialPhotoUri);
  }, [visible, initialPhotoUri, decodeUri]);

  async function pickPhoto(useCamera: boolean) {
    try {
      const permission = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPhase("error");
        setMessage(
          useCamera
            ? "WMPC needs camera access to photograph a barcode. Allow it, or type the code instead."
            : "Camera roll access is needed to upload a barcode photo. Allow it, or type the code instead.",
        );
        return;
      }
      const picked = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.8,
          });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      await decodeUri(
        asset.uri,
        asset.fileName ?? "barcode.jpg",
        asset.mimeType ?? "image/jpeg",
      );
    } catch (error) {
      setPhase("error");
      setMessage(apiErrorMessage(error, "WMPC could not open that photo"));
    }
  }

  const qr = lookup?.qr ?? null;
  const matches: BarcodeProductMatch[] = lookup?.found && lookup.product
    ? [lookup.product, ...(lookup.additionalMatches ?? [])]
    : [];
  const alternatives = lookup?.found ? [] : (lookup?.alternatives ?? []);
  const Scanner = scannerReady && scanner ? scanner.BarCodeScanner : null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss barcode search"
        />
        <View style={styles.card}>
          <View style={styles.header}>
            <Ionicons name="barcode-outline" size={20} color={colors.primary[700]} />
            <Text style={styles.title} accessibilityRole="header">
              Barcode &amp; QR search
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close barcode search"
            >
              <Ionicons name="close" size={20} color={colors.text.muted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled">
            {phase === "camera" && Scanner ? (
              <View style={styles.cameraWrap}>
                <Scanner
                  onBarCodeScanned={handled ? undefined : onScanned}
                  barCodeTypes={SCANNER_TYPES}
                  torchMode={torchOn ? "on" : "off"}
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.cameraOverlay} pointerEvents="none" />
                <View style={styles.cameraControls}>
                  <Pressable
                    onPress={() => setTorchOn((value) => !value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: torchOn }}
                    accessibilityLabel={torchOn ? "Turn torch off" : "Turn torch on"}
                    style={[styles.chip, torchOn && styles.chipActive]}
                  >
                    <Ionicons
                      name={torchOn ? "flashlight" : "flashlight-outline"}
                      size={15}
                      color={torchOn ? "#ffffff" : colors.text.secondary}
                    />
                    <Text style={[styles.chipText, torchOn && styles.chipTextActive]}>
                      Torch
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => { setScannerReady(false); setPhase("idle"); }}
                    accessibilityRole="button"
                    accessibilityLabel="Stop camera"
                    style={styles.chip}
                  >
                    <Ionicons name="stop-circle-outline" size={15} color={colors.text.secondary} />
                    <Text style={styles.chipText}>Stop</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {phase === "looking-up" ? (
              <View style={styles.busy}>
                <ActivityIndicator color={colors.primary[700]} />
                <Text style={styles.busyText}>Looking this code up in the WMPC catalogue…</Text>
              </View>
            ) : null}

            {phase === "error" && message ? (
              <View style={styles.errorBox} accessibilityRole="alert">
                <Ionicons name="alert-circle-outline" size={17} color={colors.danger[600]} />
                <Text style={styles.errorText}>{message}</Text>
              </View>
            ) : null}

            {phase === "result" && lookup ? (
              <View style={styles.resultBox}>
                <Text style={styles.resultLabel}>
                  {lookup.found
                    ? `Matched by ${lookup.matchedBy ?? "identifier"}`
                    : "No matching listing"}
                </Text>
                <Text style={styles.resultCode}>{lookup.code}</Text>
                <Text style={styles.resultFormat}>{lookup.format}</Text>
                <Text style={styles.resultMessage}>{lookup.message}</Text>

                {qr ? (
                  <View style={styles.qrBox}>
                    <Text style={styles.qrTitle}>
                      QR code · {qr.label ?? qr.kind}
                    </Text>
                    {qr.warning ? <Text style={styles.qrWarning}>{qr.warning}</Text> : null}
                    {qr.action === "OPEN_INTERNAL" && qr.path ? (
                      <Pressable
                        onPress={() => { onClose(); onSearchText?.(qr.path as string); }}
                        accessibilityRole="button"
                        style={styles.secondary}
                      >
                        <Text style={styles.secondaryText}>Open the WMPC page</Text>
                      </Pressable>
                    ) : null}
                    {qr.action === "COPY" && qr.text ? (
                      <Text style={styles.qrPayload} selectable>
                        {qr.text}
                      </Text>
                    ) : null}
                    <Text style={styles.qrNote}>
                      WMPC never opens an unknown QR link automatically and never runs its contents.
                    </Text>
                  </View>
                ) : null}

                {matches.map((match) => (
                  <Pressable
                    key={`match-${match.id}`}
                    onPress={() => { onClose(); onProduct(match); }}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${match.name}`}
                    style={styles.matchRow}
                  >
                    {match.image ? (
                      <View style={styles.thumb}>
                        <Ionicons name="image-outline" size={16} color={colors.text.faint} />
                      </View>
                    ) : (
                      <View style={styles.thumb}>
                        <Ionicons name="cube-outline" size={16} color={colors.text.faint} />
                      </View>
                    )}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.matchName} numberOfLines={2}>{match.name}</Text>
                      <Text style={styles.matchMeta} numberOfLines={1}>
                        {match.vendor?.name ?? "WMPC vendor"}
                        {match.vendor?.is_verified ? " · Verified" : ""}
                      </Text>
                      <Text style={styles.matchPrice}>
                        {match.currency === "NGN" ? "₦" : `${match.currency} `}
                        {Number(match.price).toLocaleString()}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.text.faint} />
                  </Pressable>
                ))}

                {!lookup.found ? (
                  <>
                    <Text style={styles.alternativesHeading}>
                      Closest published listings — WMPC does not invent a product
                    </Text>
                    {alternatives.length === 0 ? (
                      <Text style={styles.hint}>
                        Nothing published matches this code. A vendor can attach it to their
                        product from the vendor dashboard so the next scan resolves.
                      </Text>
                    ) : null}
                    {alternatives.map((match) => (
                      <Pressable
                        key={`alt-${match.id}`}
                        onPress={() => { onClose(); onProduct(match); }}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${match.name}`}
                        style={styles.matchRow}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.matchName} numberOfLines={2}>{match.name}</Text>
                          <Text style={styles.matchMeta} numberOfLines={1}>
                            {match.vendor?.name ?? "WMPC vendor"}
                          </Text>
                          <Text style={styles.matchPrice}>
                            {match.currency === "NGN" ? "₦" : `${match.currency} `}
                            {Number(match.price).toLocaleString()}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.text.faint} />
                      </Pressable>
                    ))}
                  </>
                ) : null}
              </View>
            ) : null}

            {phase !== "camera" ? (
              <View style={styles.actions}>
                <Pressable
                  onPress={openCamera}
                  disabled={!scanner}
                  accessibilityRole="button"
                  accessibilityLabel="Scan with camera"
                  style={({ pressed }) => [styles.primary, (!scanner || pressed) && styles.pressed]}
                >
                  <Ionicons name="scan-outline" size={17} color="#ffffff" />
                  <Text style={styles.primaryText}>Scan with camera</Text>
                </Pressable>
                {!scanner ? (
                  <Text style={styles.hint}>
                    On-device scanning is unavailable in this build — the two options below work
                    everywhere.
                  </Text>
                ) : null}
                <View style={styles.row}>
                  <Pressable
                    onPress={() => void pickPhoto(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Photograph a barcode"
                    style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
                  >
                    <Ionicons name="camera-outline" size={16} color={colors.text.primary} />
                    <Text style={styles.secondaryText}>Photograph</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void pickPhoto(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Upload a barcode photo"
                    style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
                  >
                    <Ionicons name="image-outline" size={16} color={colors.text.primary} />
                    <Text style={styles.secondaryText}>Upload</Text>
                  </Pressable>
                </View>
                <View style={styles.manualRow}>
                  <TextInput
                    value={manual}
                    onChangeText={setManual}
                    placeholder="Type the code, SKU or QR text"
                    placeholderTextColor={colors.text.faint}
                    accessibilityLabel="Barcode, SKU or QR text"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    style={styles.input}
                  />
                  <Pressable
                    onPress={() => void runLookup(manual)}
                    disabled={!manual.trim() || phase === "looking-up"}
                    accessibilityRole="button"
                    accessibilityLabel="Look up this code"
                    style={({ pressed }) => [
                      styles.lookUp,
                      (!manual.trim() || pressed) && styles.pressed,
                    ]}
                  >
                    <Text style={styles.lookUpText}>Look up</Text>
                  </Pressable>
                </View>
                <Text style={styles.hint}>
                  Accepts EAN-13, EAN-8, UPC-A, UPC-E, Code 128, a vendor SKU or serial, or QR text.
                  Photos are decoded on the WMPC server and discarded — nothing is stored.
                </Text>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.55)",
  },
  card: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    backgroundColor: colors.surface,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
    ...shadows.raised,
  },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { ...typography.subtitle, flex: 1, color: colors.text.primary },
  cameraWrap: {
    height: 260,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.chrome[900],
  },
  cameraOverlay: {
    position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.35)",
    borderRadius: radius.lg,
  },
  cameraControls: {
    position: "absolute",
    bottom: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  chipActive: { backgroundColor: colors.primary[700] },
  chipText: { ...typography.small, color: colors.text.secondary, fontWeight: "700" },
  chipTextActive: { color: "#ffffff" },
  busy: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  busyText: { ...typography.body, color: colors.text.muted, flex: 1 },
  errorBox: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.danger[50],
    borderWidth: 1,
    borderColor: colors.danger[200],
  },
  errorText: { ...typography.caption, color: colors.danger[700], flex: 1, lineHeight: 19 },
  resultBox: { gap: spacing.xs },
  resultLabel: {
    ...typography.small,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: colors.text.muted,
  },
  resultCode: { ...typography.subtitle, color: colors.text.primary, fontVariant: ["tabular-nums"] },
  resultFormat: { ...typography.small, color: colors.text.muted },
  resultMessage: { ...typography.body, color: colors.text.secondary, marginTop: 2 },
  qrBox: {
    marginTop: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  qrTitle: { ...typography.small, fontWeight: "800", color: colors.text.primary },
  qrWarning: { ...typography.caption, color: colors.warning[700] },
  qrPayload: { ...typography.small, color: colors.text.secondary, fontVariant: ["tabular-nums"] },
  qrNote: { ...typography.caption, color: colors.text.faint, fontSize: 11, lineHeight: 16 },
  alternativesHeading: {
    ...typography.small,
    fontWeight: "800",
    color: colors.text.primary,
    marginTop: spacing.sm,
  },
  matchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  thumb: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  matchName: { ...typography.body, fontWeight: "700", color: colors.text.primary },
  matchMeta: { ...typography.small, color: colors.text.muted, fontSize: 12 },
  matchPrice: { ...typography.body, fontWeight: "800", color: colors.text.primary, marginTop: 2 },
  actions: { gap: spacing.sm },
  row: { flexDirection: "row", gap: spacing.sm },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.primary[700],
  },
  primaryText: { color: "#ffffff", fontWeight: "700", fontSize: 15 },
  secondary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  secondaryText: { color: colors.text.primary, fontWeight: "600", fontSize: 14 },
  manualRow: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  input: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.text.primary,
    backgroundColor: colors.background,
    ...typography.body,
  },
  lookUp: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary[700],
  },
  lookUpText: { color: "#ffffff", fontWeight: "700", fontSize: 14 },
  hint: { ...typography.caption, color: colors.text.faint, fontSize: 11.5, lineHeight: 16 },
  pressed: { opacity: 0.7 },
});

export default BarcodeScanSheet;
