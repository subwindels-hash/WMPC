// COPY restores explicit IDs, not sequence state. This helper is for the
// quiescent, newly recreated drill database only. Never advance the source.
export function nextFloor(sourceNext, targetNext, maximumId, limit) {
  const floor = [BigInt(sourceNext), BigInt(targetNext)];
  if (maximumId !== null) floor.push(BigInt(maximumId) + 1n);
  const next = floor.reduce((a, b) => (a > b ? a : b));
  if (next > BigInt(limit)) throw Error('Sequence exhausted');
  return next;
}

async function catalog(db, tables) {
  const { rows } = await db.query(
    `SELECT format('%I.%I',n.nspname,s.relname) AS seq,
      format('%I.%I',n.nspname,t.relname) AS relation, quote_ident(a.attname) AS col,
      q.seqmax::text AS ceiling, q.seqincrement=1 AND NOT q.seqcycle AND q.seqcache=1 AS supported
    FROM pg_catalog.pg_sequence q
    JOIN pg_catalog.pg_class s ON s.oid=q.seqrelid
    JOIN pg_catalog.pg_depend d ON d.objid=s.oid AND d.classid='pg_class'::regclass
      AND d.refclassid='pg_class'::regclass AND d.deptype IN ('a','i')
    JOIN pg_catalog.pg_class t ON t.oid=d.refobjid AND t.relnamespace=s.relnamespace
    JOIN pg_catalog.pg_namespace n ON n.oid=t.relnamespace
    JOIN pg_catalog.pg_attribute a ON a.attrelid=t.oid AND a.attnum=d.refobjsubid AND NOT a.attisdropped
    WHERE n.nspname='public' AND t.relname=ANY($1::text[]) ORDER BY s.relname`,
    [tables],
  );
  if (!rows.length || rows.some((row) => !row.supported)) throw Error('Unsupported drill sequence catalog');
  return rows;
}

// Identifiers are schema-qualified and quoted by PostgreSQL above. Numeric
// strings stay exact even for bigint IDs beyond JS Number.MAX_SAFE_INTEGER.
async function readNext(db, seq) {
  const {
    rows: [row],
  } = await db.query(`SELECT last_value::text AS value, is_called FROM ${seq}`);
  return BigInt(row.value) + (row.is_called ? 1n : 0n);
}

export async function captureSequences(db, tables) {
  const entries = await catalog(db, tables);
  const next = new Map();
  for (const { seq } of entries) next.set(seq, await readNext(db, seq));
  return { entries, next };
}

export async function restoreDrillSequences(db, tables, source) {
  const {
    rows: [identity],
  } = await db.query('SELECT current_database() AS name');
  if (identity.name !== 'wmpc_drill') throw Error('Expected isolated drill target');
  const target = await captureSequences(db, tables);
  if (JSON.stringify(source.entries) !== JSON.stringify(target.entries))
    throw Error('Drill sequence catalog mismatch');
  const changes = [];
  let behindRows = 0;
  for (const { seq, relation, col, ceiling } of target.entries) {
    const {
      rows: [row],
    } = await db.query(`SELECT max(${col})::text AS highest FROM ${relation}`);
    const current = target.next.get(seq);
    const floor = nextFloor(source.next.get(seq), current, row.highest, ceiling);
    if (row.highest !== null && current <= BigInt(row.highest)) behindRows++;
    if (floor > current) changes.push({ seq, floor });
  }
  // Sequence changes are not transactional. Plan everything before setting
  // anything, and discard the drill target if any statement fails.
  for (const { seq, floor } of changes) {
    await db.query('SELECT pg_catalog.setval($1::regclass, $2::bigint, false)', [seq, floor.toString()]);
    if ((await readNext(db, seq)) !== floor) throw Error('Restored sequence did not match planned next value');
  }
  return { verified: target.entries.length, advanced: changes.length, behindRows };
}
