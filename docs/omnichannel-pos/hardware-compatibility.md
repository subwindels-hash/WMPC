# POS Hardware Compatibility

Status: verified against the shipped WMPC POS web app (2026-10-31). The POS is a
browser application; hardware support comes from standard web/platform APIs plus
ESC/POS command output — there are no native vendor drivers bundled.

## Cash drawers

- Any drawer that opens on a low pulse through an RJ11 kick port connected to a
  supported receipt printer (industry-standard 24V/12V pulse).
- WMPC prints a bare ESC/POS drawer-kick sequence (`ESC p`) as part of the receipt
  payload; the printer relays it to the drawer port.
- No direct browser control of drawers is possible without a printer bridge.

## Receipt printers

- Class: ESC/POS thermal printers (58mm or 80mm), USB-CDC, serial, or Bluetooth
  (SPP) attached to the terminal device.
- Verified reference device: Cashino CTR582C (ESC/POS, 58mm).
- WMPC generates ESC/POS-ready receipt text (store, branch, terminal, cashier,
  line items, VAT at the configured class rate, tender/change, reference).
  Printing happens through:
  - the browser print dialog (universal fallback, works with any printer the OS
    exposes), or
  - a serial-ESC/POS path where the browser exposes Web Serial and the device is
    attached to a COM/USB-serial endpoint.
- Cut commands (`GS V`) are emitted when the printer supports them; harmless when
  unsupported.

## Barcode scanners

- USB scanners in **keyboard-wedge mode** (HID) — zero configuration: scan into
  the focused barcode field.
- Bluetooth scanners that pair as HID keyboards behave identically.
- 1D codes: EAN-13/EAN-8/UPC-A/Code128/Code39. 2D (QR/DataMatrix) via camera
  scanning is not part of the terminal hardware page.
- Detected codes resolve through `GET /pos/products/barcode`, which also returns
  the detected barcode format.

## Customer-facing displays

- ESC/POS VFD/LCD pole displays driven by the printer's display commands are not
  emitted by WMPC today (known limitation). A second tablet/phone showing the
  public cart summary is the supported pattern.

## Terminals (the device running POS)

- Desktop/laptop with a Chromium-family browser (recommended: Chrome/Edge — Web
  Serial availability check) or tablet (iPad Safari, Android Chrome).
- The POS layout is responsive down to a 10-inch tablet portrait view.
- Network: online normally; offline mode queues sales locally (see
  `offline-sync.md`).

## What WMPC checks at runtime

The Hardware page (`/pos/hardware`) reports:

- Web Serial support of the current browser,
- stored terminal registration (id/name/branch/offline credit),
- per-printer online/offline state.

Hardware is never required to run POS: checkout works screen-only.

## What is explicitly out of scope (today)

- Native OEM drivers (Epson, Star, etc.) — integration happens via ESC/POS bytes
  or the OS print stack.
- Weighing scales, PIN pads, age-verification peripherals.
- Cash-drawer status sensing (open/close detection).
