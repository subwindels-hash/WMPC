-- D7.8 design review only. Run inside a read-only transaction on a disposable
-- local copy. Metadata only: never reads identity, product or licensing rows.
WITH parents(relation) AS (
  VALUES ('users'), ('developer_accounts'), ('developer_organizations'),
    ('organizations'), ('organization_members'), ('products'), ('digital_products'), ('license_requests')
)
SELECT p.relation, a.attnotnull AS tenant_required,
  t.relrowsecurity AS rls, t.relforcerowsecurity AS forced,
  EXISTS (
    SELECT FROM pg_index i WHERE i.indrelid = t.oid AND i.indisunique AND i.indisvalid
      AND i.indpred IS NULL AND i.indnkeyatts = 2
      AND ((i.indkey[0] = a.attnum AND i.indkey[1] = k.attnum)
        OR (i.indkey[1] = a.attnum AND i.indkey[0] = k.attnum))
  ) AS tenant_id_pair
FROM parents p
LEFT JOIN pg_class t ON t.oid = to_regclass('public.' || p.relation)
LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
LEFT JOIN pg_attribute k ON k.attrelid = t.oid AND k.attname = 'id' AND NOT k.attisdropped
ORDER BY p.relation;
