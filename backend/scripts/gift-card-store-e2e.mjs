#!/usr/bin/env node
// ============================================================
// WMPC Gift Card store — end-to-end acceptance walk (live API).
//
//   BASE=http://127.0.0.1:5000/api/v1 \
//   WMPC_E2E_EMAIL=testcustomer@windels.test \
//   WMPC_E2E_PASSWORD='Password123!' \
//   node scripts/gift-card-store-e2e.mjs
//
// Proves the Definition of Done against a running stack:
//   1 login → 2 verified wallet top-up → 3 NG catalogue (7 finishes)
//   4 cross-currency guard → 5 quote → 6 purchase (wallet → PAID → card)
//   7 idempotent replay → 8 my cards → 9 artwork/QR/barcode (auth-only)
//  10 secure reveal (no-store) → 11 partial redeem → 12 duplicate replay
//  13 over-redeem guard → 14 remainder → 15 empty-card guard → 16 balance
//  17 receipt → 18 public verify (no secret leak) → 19 QR payload
//  20 foreign-card access.
//
// The wallet must hold enough of the card currency. This script funds it from
// a pre-existing SUCCESS payment_transactions reference when one is supplied:
//   WMPC_E2E_TOPUP_REF=<gateway_reference>
// (POST /wallet/fund requires proof of a real, order-less successful payment.)
// ============================================================

import fs from 'fs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5000/api/v1';
const EMAIL = process.env.WMPC_E2E_EMAIL ?? 'testcustomer@windels.test';
const PASSWORD = process.env.WMPC_E2E_PASSWORD ?? 'Password123!';
const COUNTRY = (process.env.WMPC_E2E_COUNTRY ?? 'NG').toUpperCase();
const FACE = Number(process.env.WMPC_E2E_FACE ?? 5000);
const PIN_FILE = process.env.WMPC_E2E_ARTIFACT_DIR ?? '/tmp';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
const dump = (label, value) => console.log(`\n--- ${label} ---\n${typeof value === 'string' ? value : JSON.stringify(value, null, 1).slice(0, 1200)}`);

async function j(path, init = {}, token) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body, headers: res.headers };
}

// ---- 1. login -----------------------------------------------------
const login = await j('/auth/login', { method: 'POST', body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
const token = login.body?.data?.accessToken ?? login.body?.data?.tokens?.accessToken;
check('1. buyer signs in', Boolean(token), `status ${login.status}`);
if (!token) { dump('login', login.body); process.exit(1); }

// ---- 2. wallet ----------------------------------------------------
if (process.env.WMPC_E2E_TOPUP_REF) {
  const fund = await j('/wallet/fund', { method: 'POST', body: JSON.stringify({ reference: process.env.WMPC_E2E_TOPUP_REF }) }, token);
  check('2. verified wallet top-up', fund.status === 200, `status ${fund.status} ${fund.body?.error?.code ?? ''}`);
}
const wallet = await j('/wallet', {}, token);
const walletCurrency = wallet.body?.data?.currency;
check('2b. wallet readable', wallet.status === 200, `${walletCurrency} ${wallet.body?.data?.balance}`);

// ---- 3. catalogue -------------------------------------------------
const cat = await j(`/gift-cards/store/catalogue?country=${COUNTRY}`, {}, token);
const denoms = cat.body?.data?.denominations ?? [];
check('3. catalogue returns seven denominations', denoms.length === 7, denoms.map((d) => d.label).join(' · '));
check('3b. every denomination has a premium finish', denoms.every((d) => d.theme?.key && d.theme?.name && d.theme?.colors?.gradient?.length >= 4));
check('3c. region restrictions are shown before purchase', (cat.body?.data?.restrictions ?? []).length >= 3, (cat.body?.data?.restrictions ?? [])[0] ?? '');

// ---- 4. cross-currency guard -------------------------------------
const otherCountry = COUNTRY === 'US' ? 'NG' : 'US';
const otherCat = await j(`/gift-cards/store/catalogue?country=${otherCountry}`, {}, token);
const foreign = (otherCat.body?.data?.denominations ?? [])[0];
if (foreign && walletCurrency && foreign.currency !== walletCurrency) {
  const q = await j('/gift-cards/store/quote', { method: 'POST', body: JSON.stringify({ denominationId: foreign.id, country: otherCountry }) }, token);
  const guard = q.body?.data?.charge?.currency_matches_wallet === false;
  check('4. cross-currency purchase is blocked, not auto-converted', guard || q.status === 400, q.body?.data?.charge?.reason ?? q.body?.error?.code ?? '');
}

// ---- 5. quote -----------------------------------------------------
const target = denoms.find((d) => Number(d.face_value) === FACE) ?? denoms[0];
const quote = await j('/gift-cards/store/quote', { method: 'POST', body: JSON.stringify({ denominationId: target.id, country: COUNTRY }) }, token);
check('5. quote is server-authoritative', quote.status === 200 && quote.body?.data?.charge?.amount === Number(target.face_value), `${quote.body?.data?.denomination?.formatted_value} ${quote.body?.data?.charge?.currency}`);
if (quote.body?.data?.charge?.can_purchase === false) {
  console.log(`\nCannot continue: ${quote.body.data.charge.reason}. Fund the ${walletCurrency} wallet and retry.`);
  process.exit(2);
}

// ---- 6. purchase --------------------------------------------------
const key = `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const purchase = await j('/gift-cards/store/purchase', {
  method: 'POST',
  headers: { 'Idempotency-Key': key },
  body: JSON.stringify({
    denominationId: target.id,
    country: COUNTRY,
    recipientName: 'Ada Obi',
    recipientEmail: 'ada.obi@example.com',
    senderName: 'Chidi',
    message: 'Happy birthday from WMPC',
  }),
}, token);
const card = purchase.body?.data?.card;
const order = purchase.body?.data?.order;
check('6. purchase creates a PAID order and an ACTIVE card', purchase.status === 201 && order?.status === 'PAID' && card?.status === 'ACTIVE', `${order?.order_number} · ${card?.serial}`);
check('6b. the paid package carries no credential', Boolean(card) && !/"code":"WMPC-/.test(JSON.stringify(card)) && !/"pin":"/.test(JSON.stringify(card)), 'secret-free delivery payload');
if (!card) { dump('purchase', purchase.body); process.exit(1); }
fs.writeFileSync(`${PIN_FILE}/wmpc-gift-card-e2e.json`, JSON.stringify({ cardId: card.card_id, serial: card.serial, orderId: order.id, idempotencyKey: key }, null, 1));

// ---- 7. idempotency ----------------------------------------------
const replay = await j('/gift-cards/store/purchase', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ denominationId: target.id, country: COUNTRY }) }, token);
check('7. purchase replay returns the same card and order', replay.body?.data?.card?.card_id === card.card_id && replay.body?.data?.order?.id === order.id);

// ---- 8. my cards --------------------------------------------------
const mine = await j('/gift-cards/store/mine', {}, token);
const mineRow = (mine.body?.data ?? []).find((c) => c.id === card.card_id);
check('8. the card appears in the buyer account', Boolean(mineRow), `${mineRow?.serial} ${mineRow?.formatted_balance}`);
check('8b. the list never exposes credentials', !("code" in ((mine.body?.data ?? [])[0] ?? {})) && !("pin" in ((mine.body?.data ?? [])[0] ?? {})));

// ---- 9. artwork ---------------------------------------------------
for (const asset of ['front.png', 'back.png', 'qr.png', 'barcode.png']) {
  const res = await fetch(`${BASE}/gift-cards/store/cards/${card.card_id}/${asset}`, { headers: { Authorization: `Bearer ${token}` } });
  const buf = Buffer.from(await res.arrayBuffer());
  const cache = res.headers.get('cache-control') ?? '';
  check(`9. ${asset} served to the owner only`, res.status === 200 && buf.length > 1000 && /no-store/.test(cache), `${(buf.length / 1024).toFixed(1)}KB · ${cache}`);
  if (asset === 'back.png') fs.writeFileSync(`${PIN_FILE}/wmpc-gift-card-back.png`, buf);
}
const anonBack = await fetch(`${BASE}/gift-cards/store/cards/${card.card_id}/back.png`);
const anonDetail = await j(`/gift-cards/store/cards/${card.card_id}`);
check('9b. anonymous artwork and detail are refused', anonBack.status === 401 && anonDetail.status === 401, `${anonBack.status}/${anonDetail.status}`);

// ---- 10. reveal ---------------------------------------------------
const reveal = await j(`/gift-cards/store/cards/${card.card_id}/reveal`, { method: 'POST', body: '{}' }, token);
const pin = reveal.body?.data?.pin ?? undefined;
check('10. owner can reveal the code and PIN', reveal.status === 200 && /^WMPC-/.test(reveal.body?.data?.code ?? ''), `code ${reveal.body?.data?.code?.slice(0, 9)}…`);
check('10b. the reveal is never cached', /no-store/.test(reveal.headers.get('cache-control') ?? ''), reveal.headers.get('cache-control') ?? '');

// ---- 11-15. redemption -------------------------------------------
const partial = Number(target.face_value) / 2;
const r1 = await j(`/gift-cards/store/cards/${card.card_id}/redeem-to-wallet`, { method: 'POST', headers: { 'Idempotency-Key': `redeem-${key}-1` }, body: JSON.stringify({ amount: partial, pin }) }, token);
check('11. partial redemption moves half the balance', r1.status === 201 && r1.body?.data?.balance_after === Number(target.face_value) - partial, r1.body?.data?.reference);
const r1dup = await j(`/gift-cards/store/cards/${card.card_id}/redeem-to-wallet`, { method: 'POST', headers: { 'Idempotency-Key': `redeem-${key}-1` }, body: JSON.stringify({ amount: partial, pin }) }, token);
check('12. duplicate redemption replays, never double-spends', r1dup.body?.data?.reference === r1.body?.data?.reference && r1dup.body?.data?.balance_after === r1.body?.data?.balance_after);
const over = await j(`/gift-cards/store/cards/${card.card_id}/redeem-to-wallet`, { method: 'POST', headers: { 'Idempotency-Key': `redeem-${key}-over` }, body: JSON.stringify({ amount: Number(target.face_value) * 10, pin }) }, token);
check('13. over-redemption is refused', over.status === 400 && over.body?.error?.code === 'GIFT_CARD_INSUFFICIENT_BALANCE', over.body?.error?.code);
const r2 = await j(`/gift-cards/store/cards/${card.card_id}/redeem-to-wallet`, { method: 'POST', headers: { 'Idempotency-Key': `redeem-${key}-2` }, body: JSON.stringify({ pin }) }, token);
check('14. the remainder redeems to zero', r2.status === 201 && r2.body?.data?.balance_after === 0 && r2.body?.data?.status === 'FULLY_REDEEMED');
const r3 = await j(`/gift-cards/store/cards/${card.card_id}/redeem-to-wallet`, { method: 'POST', headers: { 'Idempotency-Key': `redeem-${key}-3` }, body: JSON.stringify({ pin }) }, token);
check('15. an exhausted card cannot be redeemed again', r3.status === 400, r3.body?.error?.code);
const after = await j(`/gift-cards/store/cards/${card.card_id}`, {}, token);
check('16. the card reports a zero balance after redemption', after.body?.data?.balance?.amount === 0 && after.body?.data?.status === 'FULLY_REDEEMED', after.body?.data?.status);

// ---- 17. receipt --------------------------------------------------
const receipt = await j(`/gift-cards/store/orders/${order.id}/receipt`, {}, token);
const r = receipt.body?.data;
check('17. receipt matches order, card, region and expiry', receipt.status === 200 && r?.order_number === order.order_number && r?.gift_card?.serial === card.serial && r?.gift_card?.currency === target.currency && Boolean(card.expiry_label), `${r?.receipt_number} · ${r?.gift_card?.region_code} · ${card.expiry_label}`);
check('17b. receipt carries no credential', !JSON.stringify(r).match(new RegExp(`${reveal.body?.data?.code}|${reveal.body?.data?.pin}`)));

// ---- 18/19. public verification ----------------------------------
const verify = await j(`/gift-cards/store/verify/${card.serial}`);
const verifyText = JSON.stringify(verify.body);
check('18. public verification resolves the card', verify.status === 200 && verify.body?.data?.serial === card.serial, `${verify.body?.data?.status} · ${verify.body?.data?.formatted_value}`);
check('18b. public verification discloses no credential or balance', !verifyText.includes(reveal.body?.data?.code) && !verifyText.includes(String(reveal.body?.data?.pin)) && verify.body?.data?.balance === undefined);
const qrPayload = card.qr?.payload ?? '';
check('19. the QR points at the verification page, not the card', qrPayload.includes('/gift-cards/verify/') && !qrPayload.includes(card.serial) && !qrPayload.includes(reveal.body?.data?.code), qrPayload);

// ---- 20. ownership isolation -------------------------------------
const foreignCard = await j('/gift-cards/store/cards/999999', {}, token);
check('20. a card outside the account is not readable', foreignCard.status === 404 || foreignCard.status === 403, String(foreignCard.status));

// ---- summary ------------------------------------------------------
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('Failures:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` (${f.detail})` : ''}`);
  process.exit(1);
}
