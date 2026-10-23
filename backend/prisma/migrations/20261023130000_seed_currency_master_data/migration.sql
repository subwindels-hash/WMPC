-- Currency master data seed (idempotent).
-- The `currencies` table is read for names/symbols/precision by the listing
-- currency selector and by rounding (precision_digits). Nothing seeded it —
-- the API degraded to showing raw codes and assumed 2 decimals everywhere.
-- ON CONFLICT DO NOTHING so operator edits (e.g. deactivating a currency or
-- fixing a symbol) are never overwritten.

INSERT INTO "currencies" ("code", "name", "symbol", "precision_digits", "is_active", "created_at") VALUES
  ('NGN', 'Nigerian Naira',        '₦',    2, true, CURRENT_TIMESTAMP),
  ('USD', 'US Dollar',             '$',    2, true, CURRENT_TIMESTAMP),
  ('GBP', 'British Pound',         '£',    2, true, CURRENT_TIMESTAMP),
  ('EUR', 'Euro',                  '€',    2, true, CURRENT_TIMESTAMP),
  ('GHS', 'Ghanaian Cedi',         'GH₵',  2, true, CURRENT_TIMESTAMP),
  ('KES', 'Kenyan Shilling',       'KSh',  2, true, CURRENT_TIMESTAMP),
  ('ZAR', 'South African Rand',    'R',    2, true, CURRENT_TIMESTAMP),
  ('CAD', 'Canadian Dollar',       'CA$',  2, true, CURRENT_TIMESTAMP),
  ('AUD', 'Australian Dollar',     'A$',   2, true, CURRENT_TIMESTAMP),
  ('CHF', 'Swiss Franc',           'CHF',  2, true, CURRENT_TIMESTAMP),
  ('INR', 'Indian Rupee',          '₹',    2, true, CURRENT_TIMESTAMP),
  ('AED', 'UAE Dirham',            'د.إ',  2, true, CURRENT_TIMESTAMP),
  ('JPY', 'Japanese Yen',          '¥',    0, true, CURRENT_TIMESTAMP),
  ('EGP', 'Egyptian Pound',        'E£',   2, true, CURRENT_TIMESTAMP),
  ('XOF', 'West African CFA Franc','CFA', 0, true, CURRENT_TIMESTAMP),
  ('XAF', 'Central African CFA Franc', 'FCFA', 0, true, CURRENT_TIMESTAMP),
  ('MAD', 'Moroccan Dirham',       'د.م.', 2, true, CURRENT_TIMESTAMP),
  ('TZS', 'Tanzanian Shilling',    'TSh',  2, true, CURRENT_TIMESTAMP),
  ('UGX', 'Ugandan Shilling',      'USh',  0, true, CURRENT_TIMESTAMP),
  ('RWF', 'Rwandan Franc',         'FRw',  0, true, CURRENT_TIMESTAMP),
  ('ETB', 'Ethiopian Birr',        'Br',   2, true, CURRENT_TIMESTAMP),
  ('SAR', 'Saudi Riyal',           '﷼',    2, true, CURRENT_TIMESTAMP),
  ('CNY', 'Chinese Yuan',          '¥',    2, true, CURRENT_TIMESTAMP),
  ('BRL', 'Brazilian Real',        'R$',   2, true, CURRENT_TIMESTAMP),
  ('TRY', 'Turkish Lira',          '₺',    2, true, CURRENT_TIMESTAMP),
  ('SGD', 'Singapore Dollar',      'S$',   2, true, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
