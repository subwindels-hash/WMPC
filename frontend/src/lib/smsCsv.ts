export interface CsvSmsContact { phone: string; name?: string; consentSource?: string }

/** Parse quoted comma-separated values without executing any spreadsheet data. */
export function parseSmsContactCsv(text: string): CsvSmsContact[] {
  if (text.length > 256_000) throw new Error('CSV must be smaller than 256 KB.');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closedQuote = false;
  // UTF-8 BOMs frequently precede even a quoted spreadsheet header.
  for (let i = text.startsWith('\uFEFF') ? 1 : 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') { quoted = false; closedQuote = true; }
      else cell += ch;
    } else if (closedQuote && (ch === ' ' || ch === '\t')) {
      // Optional whitespace after a closed quoted field is not part of it.
      continue;
    } else if (closedQuote && ch !== ',' && ch !== '\n' && ch !== '\r') {
      throw new Error('Malformed CSV after a quoted field.');
    } else if (ch === '"') {
      if (cell.length !== 0) throw new Error('Malformed CSV quote.');
      quoted = true;
    } else if (ch === ',') { row.push(cell); cell = ''; closedQuote = false; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell); cell = ''; closedQuote = false;
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (quoted) throw new Error('CSV has an unterminated quoted field.');
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  if (rows.length < 2) throw new Error('Add a header and at least one contact.');
  const header = rows[0].map((value) => value.replace(/^\uFEFF/, '').trim().toLowerCase());
  const phoneAliases = ['phone', 'number', 'phone_number'];
  const sourceAliases = ['consent_source', 'consent source'];
  const phone = header.findIndex((value) => phoneAliases.includes(value));
  const name = header.indexOf('name');
  const source = header.findIndex((value) => sourceAliases.includes(value));
  if (phone < 0) throw new Error('CSV needs a phone column. Optional columns: name, consent_source.');
  if (header.filter((value) => phoneAliases.includes(value)).length > 1 ||
      header.filter((value) => value === 'name').length > 1 ||
      header.filter((value) => sourceAliases.includes(value)).length > 1) {
    throw new Error('CSV contains ambiguous duplicate contact columns.');
  }
  if (rows.slice(1).some((line) => line.slice(header.length).some((value) => value.trim()))) {
    throw new Error('CSV row has more columns than the header. Quote fields containing commas.');
  }
  const result = rows.slice(1).map((line) => ({ phone: (line[phone] ?? '').trim(),
    ...(name >= 0 && line[name]?.trim() ? { name: line[name].trim() } : {}),
    ...(source >= 0 && line[source]?.trim() ? { consentSource: line[source].trim() } : {}),
  }));
  if (result.length > 500) throw new Error('Import at most 500 contacts at a time.');
  if (result.some((contact) => !contact.phone)) throw new Error('Every contact needs a phone number.');
  return result;
}
