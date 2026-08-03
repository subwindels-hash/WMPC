import QRCode from 'qrcode';

// ---- QR code generation for event tickets ----

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: 'M',
    width: 256,
    margin: 2,
  });
}

export function buildTicketPayload(code: string, eventId: number): string {
  // Compact, verifiable payload embedded in the QR
  return JSON.stringify({ t: code, e: eventId, v: 1 });
}
