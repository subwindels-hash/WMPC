// ============================================================
// WMPC Flight Platform — e-ticket / itinerary PDF
//
// Rendered from the persisted booking, never from a client payload. It only
// draws ticket numbers that the supplier actually issued; a booking that is
// still TICKET_PENDING produces an itinerary with an explicit
// "TICKET PENDING" banner instead of an invented ticket number.
// ============================================================

import PDFDocument from 'pdfkit';

const INK = '#111827';
const MUTED = '#6b7280';
const BRAND = '#0f766e';
const LINE = '#e5e7eb';

interface PdfBooking {
  booking_ref: string;
  status: string;
  payment_status: string;
  pnr: string | null;
  ticket_numbers: unknown;
  trip_type: string;
  cabin: string;
  category: string;
  charge_amount: unknown;
  charge_currency: string;
  created_at: Date;
  itinerary: unknown;
  passengers: unknown;
  contact: unknown;
  baggage: unknown;
  fare_rules: unknown;
  tickets: Array<{
    passenger_name: string;
    passenger_type: string;
    ticket_number: string;
    pnr: string | null;
    airline_code: string;
    flight_number: string | null;
  }>;
}

interface PdfSegment {
  airlineCode?: string;
  airlineName?: string;
  flightNumber?: string;
  origin?: string;
  destination?: string;
  originName?: string;
  destinationName?: string;
  departAt?: string;
  arriveAt?: string;
  durationMinutes?: number;
  aircraft?: string;
  cabin?: string;
  bookingClass?: string;
  stops?: number;
}

interface PdfSlice {
  direction?: string;
  origin?: string;
  destination?: string;
  departDate?: string;
  segments?: PdfSegment[];
}

function formatters(currency: string) {
  const amount = new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(currency));
  return amount;
}

function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC',
  });
}

function formatTime(value?: string): string {
  if (!value) return '--:--';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(11, 16) || '--:--';
  return date.toISOString().slice(11, 16);
}

function duration(minutes?: number): string {
  if (!minutes || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function generateFlightTicketPdf(booking: PdfBooking): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 40, info: {
        Title: `WMPC e-ticket ${booking.booking_ref}`,
        Author: 'WMPC Flight Booking',
        Subject: 'Electronic ticket and itinerary',
      } });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 80;
      const left = 40;

      // Header
      doc.rect(0, 0, doc.page.width, 90).fill(BRAND);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(20).text('WMPC', left, 28);
      doc.font('Helvetica').fontSize(10).text('Flight booking · Electronic ticket & itinerary', left, 54);
      doc.font('Helvetica-Bold').fontSize(14).text(booking.booking_ref, left, 30, { width: pageWidth, align: 'right' });
      doc.font('Helvetica').fontSize(9).text(`Issued ${formatDate(booking.created_at)} UTC`, left, 52, {
        width: pageWidth, align: 'right',
      });
      doc.fillColor(INK);
      let y = 110;

      // Status banner
      const confirmed = booking.status === 'CONFIRMED';
      const banner = booking.status === 'TICKET_PENDING'
        ? 'RESERVATION CONFIRMED — TICKET PENDING: the airline has not issued e-ticket numbers yet.'
        : confirmed
          ? 'CONFIRMED — e-ticket issued. Present this document with a valid ID at check-in.'
          : `BOOKING STATUS: ${booking.status.replace(/_/g, ' ')}`;
      doc.roundedRect(left, y, pageWidth, 34, 6)
        .fillAndStroke(confirmed ? '#ecfdf5' : '#fffbeb', confirmed ? '#a7f3d0' : '#fde68a');
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(9).text(banner, left + 10, y + 12, { width: pageWidth - 20 });
      y += 50;

      // Booking facts
      const facts: Array<[string, string]> = [
        ['PNR / booking reference', booking.pnr ?? 'Pending'],
        ['Trip type', booking.trip_type.replace(/_/g, ' ')],
        ['Cabin', booking.cabin.replace(/_/g, ' ')],
        ['Route type', booking.category],
        ['Payment', `${booking.payment_status} · ${booking.charge_currency} ${formatters(String(booking.charge_amount))}`],
        ['Tickets', booking.tickets.length ? String(booking.tickets.length) : 'Not issued'],
      ];
      const colWidth = pageWidth / 3;
      facts.forEach(([label, value], index) => {
        const col = index % 3;
        const row = Math.floor(index / 3);
        const x = left + col * colWidth;
        const top = y + row * 42;
        doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(label.toUpperCase(), x, top);
        doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text(value, x, top + 12, { width: colWidth - 10 });
      });
      y += Math.ceil(facts.length / 3) * 42 + 10;

      // Passengers
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(12).text('Passengers', left, y);
      y += 18;
      const passengers = asArray<{ type?: string; title?: string; firstName?: string; lastName?: string }>(booking.passengers);
      passengers.forEach((passenger, index) => {
        const ticket = booking.tickets[index];
        doc.fillColor(INK).font('Helvetica').fontSize(9)
          .text(`${index + 1}. ${passenger.title ? `${passenger.title} ` : ''}${passenger.firstName ?? ''} ${passenger.lastName ?? ''}`.trim(), left, y);
        doc.fillColor(MUTED).fontSize(8)
          .text(`${passenger.type ?? 'ADULT'} · ${ticket ? `Ticket ${ticket.ticket_number}` : 'Ticket pending'}`, left + 260, y);
        y += 15;
      });
      if (passengers.length === 0) {
        doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('No passenger records on file', left, y);
        y += 15;
      }

      // Itinerary
      y += 10;
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(12).text('Itinerary', left, y);
      y += 18;
      for (const slice of asArray<PdfSlice>(booking.itinerary)) {
        if (y > 690) { doc.addPage(); y = 50; }
        const header = `${slice.origin ?? ''} → ${slice.destination ?? ''} · ${slice.departDate ?? ''}`;
        doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(10).text(header, left, y);
        y += 14;
        for (const segment of slice.segments ?? []) {
          if (y > 700) { doc.addPage(); y = 50; }
          doc.fillColor(INK).font('Helvetica-Bold').fontSize(9)
            .text(`${segment.airlineCode ?? ''} ${segment.flightNumber ?? ''}`, left, y);
          doc.fillColor(INK).font('Helvetica').fontSize(9)
            .text(`${formatTime(segment.departAt)} ${segment.origin ?? ''}`, left + 90, y);
          doc.fillColor(MUTED).fontSize(8)
            .text(`${segment.originName ?? ''} → ${segment.destinationName ?? ''}`, left + 150, y + 1, { width: 210 });
          doc.fillColor(INK).fontSize(9).text(`${formatTime(segment.arriveAt)} ${segment.destination ?? ''}`, left + 370, y);
          doc.fillColor(MUTED).fontSize(8).text(duration(segment.durationMinutes), left + 460, y + 1, { width: 80, align: 'right' });
          y += 13;
          doc.moveTo(left, y).lineTo(left + pageWidth, y).strokeColor(LINE).lineWidth(0.5).stroke();
          y += 6;
        }
        y += 8;
      }

      // Tickets
      if (booking.tickets.length > 0) {
        if (y > 640) { doc.addPage(); y = 50; }
        doc.fillColor(INK).font('Helvetica-Bold').fontSize(12).text('E-ticket numbers', left, y);
        y += 16;
        for (const ticket of booking.tickets) {
          doc.fillColor(INK).font('Helvetica-Bold').fontSize(9).text(ticket.ticket_number, left, y);
          doc.fillColor(MUTED).font('Helvetica').fontSize(8)
            .text(`${ticket.passenger_name} · ${ticket.airline_code} ${ticket.flight_number ?? ''} · PNR ${ticket.pnr ?? booking.pnr ?? '—'}`, left + 150, y + 1, { width: pageWidth - 150 });
          y += 14;
        }
        y += 6;
      }

      // Baggage + fare conditions
      const baggage = booking.baggage as Record<string, string> | null;
      const rules = booking.fare_rules as { conditions?: string[]; refundable?: boolean | null; changeable?: boolean | null } | null;
      if (y > 660) { doc.addPage(); y = 50; }
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text('Baggage allowance', left, y);
      y += 14;
      for (const [key, value] of Object.entries(baggage ?? {})) {
        doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(`${key}: ${value}`, left, y);
        y += 12;
      }
      if (!baggage || Object.keys(baggage).length === 0) {
        doc.fillColor(MUTED).font('Helvetica').fontSize(8).text('Baggage allowance is per the airline fare rules.', left, y);
        y += 12;
      }
      y += 4;
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text('Fare conditions', left, y);
      y += 14;
      const conditions = rules?.conditions ?? [];
      if (conditions.length === 0) {
        doc.fillColor(MUTED).font('Helvetica').fontSize(8).text('Fare conditions are those of the operating airline.', left, y);
        y += 12;
      }
      for (const condition of conditions.slice(0, 8)) {
        doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(`• ${condition}`, left, y, { width: pageWidth });
        y += 12;
      }

      // Footer
      doc.fillColor(MUTED).font('Helvetica').fontSize(7).text(
        'This document is generated from the WMPC booking record. It is not a boarding pass. '
        + 'Travel documents, visas and health requirements are the passenger\'s responsibility. '
        + `Supplier and airline conditions apply. Booking ${booking.booking_ref}.`,
        left, 760, { width: pageWidth, align: 'center' },
      );

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
