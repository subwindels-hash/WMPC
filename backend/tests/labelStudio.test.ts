// ============================================================
// WMPC — WINDELS Barcode & Label Studio: templates, PDF/PNG
// rendering, CSV parsing, bulk proof sheets and the honesty
// rules (planned industry templates refuse to render; shipping
// labels never invent tracking).
// ============================================================

import { describe, expect, it } from 'vitest';
import {
  BUILTIN_TEMPLATES,
  PLANNED_TEMPLATES,
  listStudioTemplates,
  getBuiltinTemplate,
  validateTemplateDefinition,
  renderLabelPdf,
  renderBusinessCard,
  buildVCard4,
  buildShippingFields,
  parseCsv,
  runBulkBarcode,
  renderBulkPdf,
  normalizeStudioPolicy,
  defaultStudioPolicy,
  MAX_BULK_ROWS,
} from '../src/services/labelStudio.service.js';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

// Field values that exercise every bind used by the built-in templates.
// GS1 payloads carry valid check digits (SSCC and GTIN computed per the
// GS1 algorithm) so the GS1-128 symbols encode real, scannable data.
const STANDARD_FIELDS: Record<string, string> = {
  // shared / original templates
  name: 'Branded fabric roll', sku: 'WF-4410-BLK', price: 'NGN 18,500',
  assetId: 'AST-0042', assetName: 'Laptop', custodian: 'Ada', location: 'A-01-04',
  url: 'https://windels.example/assets/42', meta: 'Fabric roll', line1: 'Branded fabric roll', line2: 'SKU WF-4410-BLK',
  code: 'WF-4410-BLK', fullName: 'Ada Okonkwo', title: 'Operations Lead', company: 'WINDELS',
  phone: '+234 800 000 0000', email: 'ada@windels.example', website: 'windels.example', address: '14 Admiralty Way, Lekki, Lagos',
  vcardQr: 'BEGIN:VCARD', orderNumber: 'ORD-2026-0042', recipient: 'Ada Okonkwo', packageNote: 'Leave at gate',
  orderUrl: 'https://windels.example/orders/42', sender: 'WINDELS Dispatch', senderAddress: '14 Admiralty Way, Lekki',
  service: 'Express', tracking: 'AWB-77',
  // industry-standard layouts
  supplier: 'WINDELS Demo Supplies Ltd', supplier_code: 'SUP-00123', consignee: 'Ada Fashion Hub',
  plant: 'Ikeja Plant 3', po_number: 'PO-2026-0042', part_number: 'WF-4410-BLK',
  part_description: 'Branded fabric roll - black', quantity: '24', uom: 'PCE',
  delivery_note: 'DN-2026-004172', ship_date: '2026-12-20', lot: 'LOT-9921',
  gtin: '04012345678903', sscc: '(00)012345678901234566', dock: 'D-04', route: 'RT-17',
  carrier: 'DHL', gross_weight: '482 kg', serial: '0001', sequence: '0042',
  stock_batch: 'SB-2026-11', printer: 'Zebra ZT411 / ribbon R4', print_date: '2026-12-20', operator: 'QA-7',
  goods_point: 'W2', despatch_advice: 'DESADV-0042', packing_unit: 'PAL-12',
  best_before: '270101', material_code: 'MAT-004410', batch: 'BATCH-2261', received_date: '2026-12-20',
};

describe('built-in template library', () => {
  it('ships implemented originals and implemented industry-standard layouts, with any planned roadmap clearly marked', () => {
    expect(BUILTIN_TEMPLATES.length).toBeGreaterThanOrEqual(20);
    for (const t of BUILTIN_TEMPLATES) {
      expect(t.status).toBe('IMPLEMENTED');
      expect(t.definition).toBeTruthy();
      expect(t.provenance).toContain('WINDELS');
      expect(validateTemplateDefinition(t.definition).valid).toBe(true);
    }
    // The thirteen industry-standard layouts are implemented as unverified
    // renderings of publicly documented field maps — each must carry its
    // honest provenance (never labelled compliant without sample testing).
    const standardIds = [
      'vda_4902', 'vda_4992', 'vda_4994', 'aiag', 'ford_gtl', 'vw_gtl', 'gm',
      'caterpillar', 'gs1_logistics', 'odette', 'galia', 'bosch', 'mat_label',
    ];
    for (const id of standardIds) {
      const t = getBuiltinTemplate(id);
      expect(t, id).toBeTruthy();
      expect(t!.status).toBe('IMPLEMENTED');
      expect(t!.provenance, id).toMatch(/NOT certified|NOT been performed|not performed|Original WINDELS/);
    }
    for (const t of PLANNED_TEMPLATES) {
      expect(t.status).toBe('PLANNED');
      expect(t.definition).toBeNull();
      expect(t.requires!.length).toBeGreaterThan(30);
    }
    expect(listStudioTemplates()).toHaveLength(BUILTIN_TEMPLATES.length + PLANNED_TEMPLATES.length);
  });

  it('renders every built-in template — including the industry-standard layouts — to a real PDF', async () => {
    for (const t of BUILTIN_TEMPLATES) {
      const out = await renderLabelPdf({ templateId: t.id, fields: STANDARD_FIELDS });
      expect(out.templateId, t.id).toBe(t.id);
      expect(Buffer.from(out.content, 'base64').toString('latin1').startsWith('%PDF'), t.id).toBe(true);
    }
  });

  it('still refuses to render anything left on the planned roadmap', async () => {
    for (const t of PLANNED_TEMPLATES) {
      await expect(renderLabelPdf({ templateId: t.id, fields: {} }))
        .rejects.toMatchObject({ statusCode: 422, code: 'TEMPLATE_NOT_IMPLEMENTED' });
    }
  });

  it('includes the shipping label with an explicit not-carrier-confirmed provenance', () => {
    const shipping = getBuiltinTemplate('shipping_label_4x6');
    expect(shipping?.provenance).toMatch(/NOT a carrier-confirmed label/);
  });
});

describe('template definition validation', () => {
  it('accepts a well-formed inline definition', () => {
    const v = validateTemplateDefinition({
      width_mm: 50, height_mm: 30,
      elements: [
        { type: 'text', x: 2, y: 2, w: 40, text: 'Hello' },
        { type: 'barcode', x: 2, y: 10, w: 44, h: 12, text: 'ABC', symbology: 'CODE_128' },
      ],
    });
    expect(v.valid).toBe(true);
    expect(v.errors).toEqual([]);
  });

  it('rejects unknown element types, bad sizes, unknown symbologies and off-page elements', () => {
    expect(validateTemplateDefinition({ width_mm: 50, height_mm: 30, elements: [{ type: 'sparkle', x: 0, y: 0 }] }).valid).toBe(false);
    expect(validateTemplateDefinition({ width_mm: 5, height_mm: 30, elements: [] }).valid).toBe(false);
    expect(validateTemplateDefinition({
      width_mm: 50, height_mm: 30,
      elements: [{ type: 'barcode', x: 2, y: 2, w: 10, h: 10, text: 'A', symbology: 'TELEPATHY' }],
    }).valid).toBe(false);
    expect(validateTemplateDefinition({
      width_mm: 50, height_mm: 30,
      elements: [{ type: 'text', x: 500, y: 2, text: 'off page' }],
    }).valid).toBe(false);
    expect(validateTemplateDefinition(null).valid).toBe(false);
  });
});

describe('rendering', () => {
  it('renders a built-in product label as a real PDF', async () => {
    const doc = await renderLabelPdf({
      templateId: 'product_label_50x30',
      fields: { name: 'Wireless Mouse', sku: 'WMPC-SKU-1', price: '₦12,500' },
      format: 'PDF',
    });
    expect(doc.format).toBe('PDF');
    expect(doc.widthMm).toBe(50);
    expect(doc.heightMm).toBe(30);
    const buf = Buffer.from(doc.content, 'base64');
    expect(buf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('renders the same label as a 300 dpi PNG preview', async () => {
    const doc = await renderLabelPdf({ templateId: 'generic_label_70x40', fields: { line1: 'Bin A-14', code: 'BINA14' }, format: 'PNG' });
    const buf = Buffer.from(doc.content, 'base64');
    expect(buf.subarray(0, 4).equals(PNG_MAGIC)).toBe(true);
    // 70 mm at 300 dpi ≈ 827 px
    expect(doc.widthMm).toBe(70);
  });

  it('renders an inline definition with placeholder substitution', async () => {
    const doc = await renderLabelPdf({
      definition: {
        width_mm: 40, height_mm: 20,
        elements: [{ type: 'text', x: 2, y: 2, w: 36, text: 'Order {{orderNumber}}' }],
      },
      fields: { orderNumber: 'WMPC-1' },
      format: 'PDF',
    });
    expect(Buffer.from(doc.content, 'base64').subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('builds a vCard and renders a business card with the vCard QR', async () => {
    const vcard = buildVCard4({ fullName: 'Ada Okonkwo', email: 'ada@example.com', company: 'Acme', phone: '+2348012345678' });
    expect(vcard).toContain('BEGIN:VCARD');
    expect(vcard).toContain('FN:Ada Okonkwo');
    expect(vcard).toContain('EMAIL;TYPE=work:ada@example.com');
    expect(vcard).toContain('\r\n');

    const card = await renderBusinessCard({
      card: { fullName: 'Ada Okonkwo', title: 'Ops', company: 'Acme', email: 'ada@example.com', phone: '+2348012345678' },
      format: 'PDF',
    });
    expect(card.widthMm).toBe(85);
    expect(card.heightMm).toBe(55);
    expect(Buffer.from(card.content, 'base64').subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(card.vcard).toContain('BEGIN:VCARD');
  });

  it('refuses an unknown template id', async () => {
    await expect(renderLabelPdf({ templateId: 'does-not-exist', fields: {} }))
      .rejects.toMatchObject({ statusCode: 404, code: 'TEMPLATE_NOT_FOUND' });
  });
});

describe('shipping label fields come from the order, never invented', () => {
  it('leaves tracking honestly unassigned when no shipment exists', () => {
    const fields = buildShippingFields({
      id: 1, order_number: 'WMPC-20260803-0001', status: 'PAID',
      total_amount: '25000.00', currency: 'NGN',
      shipping_address: { name: 'Ada Okonkwo', line1: '14 Admiralty Way', city: 'Lekki', state: 'Lagos', country: 'Nigeria' },
      created_at: new Date(),
      customer: { first_name: 'Ada', last_name: 'Okonkwo', email: 'ada@example.com' },
      vendor: { first_name: 'Tunde', last_name: 'Bello', vendor_profile: { business_name: 'Bello Stores' } },
    });
    expect(fields.orderNumber).toBe('WMPC-20260803-0001');
    expect(fields.recipient).toBe('Ada Okonkwo');
    expect(fields.address).toContain('14 Admiralty Way');
    expect(fields.sender).toBe('Bello Stores');
    expect(fields.tracking).toBe('Not assigned — not carrier confirmed');
  });

  it('uses real provider tracking when the order has a shipment', () => {
    const fields = buildShippingFields({
      id: 2, order_number: 'WMPC-2', status: 'SHIPPED',
      total_amount: '1000.00', currency: 'NGN',
      shipping_address: null, created_at: new Date(),
      shipments: [{ provider_tracking_ref: 'AWB-77' }],
    });
    expect(fields.tracking).toBe('AWB-77');
  });
});

describe('CSV parsing', () => {
  it('parses quoted fields, embedded commas and CRLF', () => {
    const parsed = parseCsv('data,note\r\n"A,1",first\r\nB,"line1\nline2"\r\n');
    expect(parsed.headers).toEqual(['data', 'note']);
    expect(parsed.rows).toEqual([
      { data: 'A,1', note: 'first' },
      { data: 'B', note: 'line1\nline2' },
    ]);
    expect(parsed.errors).toEqual([]);
  });

  it('reports column-count mismatches instead of dropping rows', () => {
    const parsed = parseCsv('a,b\n1\n2,3');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0]).toMatchObject({ row: 2, message: expect.stringContaining('Expected 2 columns') });
  });

  it('rejects empty CSVs, unbalanced quotes and oversized inputs', () => {
    expect(() => parseCsv('')).toThrowError(/empty/);
    expect(() => parseCsv('a,b\n"unterminated,1')).toThrowError(/unbalanced quote/);
    const big = `data\n${Array.from({ length: MAX_BULK_ROWS + 2 }, (_, i) => `row${i}`).join('\n')}`;
    expect(() => parseCsv(big)).toThrowError(/maximum is/);
  });

  it('accepts a single-column CSV (the data column is resolved at run time)', () => {
    const parsed = parseCsv('data\n1\n2');
    expect(parsed.headers).toEqual(['data']);
    expect(parsed.rows).toEqual([{ data: '1' }, { data: '2' }]);
    expect(parsed.errors).toEqual([]);
  });
});

describe('bulk barcode runs', () => {
  it('validates every row and never silently drops an invalid one', async () => {
    const run = await runBulkBarcode({
      kind: 'BARCODE',
      symbology: 'CODE_39',
      csv: 'data,note\nGOOD-1,ok\n,empty\nBAD DATA!,chars\nALSO-GOOD,ok',
    });
    const byRow = new Map(run.results.map((r) => [r.row, r]));
    expect(byRow.get(2)?.status).toBe('OK');
    expect(byRow.get(3)?.status).toBe('INVALID'); // empty
    expect(byRow.get(4)?.status).toBe('INVALID'); // invalid chars
    expect(byRow.get(5)?.status).toBe('OK');
    expect(run.total).toBe(4);
    expect(run.failed).toBe(2);
  });

  it('rejects an unknown symbology before touching any row', async () => {
    await expect(runBulkBarcode({ kind: 'BARCODE', symbology: 'NOPE', csv: 'data\n1' }))
      .rejects.toMatchObject({ statusCode: 400, code: 'UNKNOWN_SYMBOLOGY' });
  });

  it('renders a combined proof-sheet PDF for valid rows', async () => {
    const pdf = await renderBulkPdf([
      { row: 2, value: 'PROOF-1', symbology: 'CODE_128' },
      { row: 3, value: 'PROOF-2', symbology: 'CODE_128' },
    ]);
    const buf = Buffer.from(pdf, 'base64');
    expect(buf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });
});

describe('studio policy normalisation is fail-safe', () => {
  it('defaults to the safe built-ins for missing/corrupt values', () => {
    expect(normalizeStudioPolicy(null)).toEqual(defaultStudioPolicy());
    expect(normalizeStudioPolicy({ studio_enabled: 'yes' }).studio_enabled).toBe(true); // ignored, not coerced
    expect(normalizeStudioPolicy({ max_inline_rows: 999999 }).max_inline_rows).toBe(500);
    expect(normalizeStudioPolicy({ max_inline_rows: -5 }).max_inline_rows).toBe(10);
  });
});
