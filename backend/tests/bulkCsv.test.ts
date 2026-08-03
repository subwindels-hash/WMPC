import { describe, it, expect } from 'vitest';
import { parseProductCsv, splitCsvLines } from '../src/services/product.service.js';

describe('bulk CSV: line splitter', () => {
  it('splits simple rows', () => {
    const out = splitCsvLines('a,b,c\n1,2,3\n');
    expect(out).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });

  it('honours quoted fields with commas and escaped quotes', () => {
    const out = splitCsvLines('"name, inc","she said ""hi"""\n');
    expect(out[0]).toEqual(['name, inc', 'she said "hi"']);
  });

  it('handles CRLF line endings', () => {
    const out = splitCsvLines('a,b\r\n1,2\r\n');
    expect(out).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('bulk CSV: product parser', () => {
  const csv = `name,price,stock,description,category,tags,image_url
Ankara Gown,15000,5,Beautiful dress,Fashion,red|cotton,https://img/a.jpg
Phone Case,2500,0,,Accessories,plastic,
Bad Row,notanumber,1,,
,100,1,,
`;

  it('parses valid rows with all columns', () => {
    const { rows, errors } = parseProductCsv(csv);
    expect(rows.length).toBe(2);
    expect(rows[0]).toMatchObject({
      name: 'Ankara Gown',
      price: 15000,
      stock: 5,
      description: 'Beautiful dress',
      categorySlug: 'Fashion',
      tags: ['red', 'cotton'],
      imageUrl: 'https://img/a.jpg',
    });
    expect(rows[1].name).toBe('Phone Case');
    expect(rows[1].tags).toEqual(['plastic']);
    expect(rows[1].imageUrl).toBeUndefined();
    // errors: "notanumber" price + empty name
    expect(errors.length).toBe(2);
  });

  it('requires name and price columns', () => {
    const { rows, errors } = parseProductCsv('foo,bar\n1,2\n');
    expect(rows).toHaveLength(0);
    expect(errors[0].error).toMatch(/name.*price/);
  });

  it('rejects non-positive prices', () => {
    const { errors } = parseProductCsv('name,price\nThing,0\n');
    expect(errors[0].error).toMatch(/Invalid price/);
  });

  it('skips fully-empty rows silently', () => {
    const { rows } = parseProductCsv('name,price\nA,100\n\n\nB,200\n');
    expect(rows.map((r) => r.name)).toEqual(['A', 'B']);
  });
});
