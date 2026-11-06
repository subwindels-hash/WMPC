# Other frontend changes: review (2026-11-06)

Status: **for owner decision.** Nothing here is approved or reverted. Evidence: HEAD `d7cb0364`.

Summary of the branch's frontend source changes (against `ed2d833`):

| File | Change | Commit | Owner decision recorded? |
|---|---|---|---|
| `frontend/src/components/enterprise-home/CommunitySections.tsx` | Service cards link to `/services` instead of `/products/:id` | `38bdc5d` | **Yes.** "Enterprise home service cards link to /services (owner decision; matches commerce and Christmas variants)". |
| `frontend/src/lib/siteFooter.ts` | Adds `'/food'` to `FOOTER_HIDDEN_HREFS` (hides the legacy footer link) | `35a0d307` | **No.** See section 1. |
| `frontend/src/lib/uiCopy/*.ts` (12 files) | Adds three flight labels per language | `35a0d307` | **No.** The commit says "translations need native review". See section 2. |

---

## 1. Footer: hiding the legacy `/food` link

**Change:** `siteFooter.ts` adds `'/food'` to `FOOTER_HIDDEN_HREFS`, with the comment: "Legacy redirect to /food-vendors (same destination, listed as 'Food vendors'). Its '(legacy link)' label would be a visible, untranslated string."

**Current state on the branch:** `frontend/src/lib/siteCatalog.ts` line 70 still has `{ href: '/food', label: 'Food vendors (legacy link)', … }`. The footer hides it.

**Important: the stated reason is out of date, but the rule still does useful work.** Commit `a35e57b0` on `main` renamed the `/food` label to `'Food vendors'`, so the "(legacy link)" wording no longer exists on `main`. The footer directory, however, is built by `buildFooterDirectoryItems` (`siteFooter.ts` around line 377). It lists every catalogue page in a group, skipping only the hidden hrefs and the hrefs already shown in the footer's link columns. `/food-vendors` is already in the link columns (`siteFooter.ts` around line 122), so it is excluded. `/food` is not in the link columns, so **without the hide rule it appears a second time as "Food vendors"** in the directory. This happens on `main` as well as on the branch.

**Consequences:**
- **Keep the rule:** the footer shows one "Food vendors" entry (the `/food-vendors` link). The `/food` route still works. The code comment should be updated to give the real reason (duplicate of `/food-vendors`, not an untranslated label). That comment edit is a change the owner should approve.
- **Revert the rule:** the footer would show "Food vendors" twice. This is a visible regression on `main`'s behaviour, and it was not caused by the branch.

**Recommendation (for owner to accept or reject):** keep the rule, and approve an update to its comment. Do not revert it. `frontend/tests/components/GlobalFooter.test.tsx` references the footer, but no test in `frontend/tests` asserts on the number of "Food vendors" entries (checked by searching the test directory). A test that asserts exactly one entry would protect this behaviour; adding one needs owner approval as new scope.

---

## 2. Translations: 36 flight-label strings across 12 files

**Change:** three UI labels were registered in `EN_UI_COPY` (`en.ts`) and in each language file, so
`frontend/src/lib/uiCopy/index.ts` does not throw:
- `Search flights` → `/flights`
- `Flight checkout` → `/flights/book`
- `My flight bookings` → `/flights/bookings`

These labels are used by `frontend/src/lib/siteCatalog.ts` lines 104–106 (`Services & Experiences` group), so they appear in the navigation and footer for every language.

**Checks completed:**
- All 36 values are present (3 keys × 12 files). None are missing.
- All values are Unicode NFC-normalised. Yoruba and Igbo diacritics are stored consistently.
- The lines use the required `English\tTranslation` format.

**Not done by the agent:** native-speaker review. The agent is not a qualified reviewer for these languages, and this section does not record any approval of translation quality.

**Native-speaker review is required before merge.** Each reviewer should complete their language rows in the table below. Priority: `ha`, `ig`, `yo`, `sw`, `pcm`, and `zh`. These are the languages where the agent's confidence in the wording is lowest, and a wrong label is most likely to go unnoticed.

Points for reviewers to check (the agent's concerns, not verdicts):
- **Hausa `ajiyar jiragena`** ("my flight bookings"): check whether the possessive and plural form is the intended wording (`jirgina`, singular, is an alternative).
- **Igbo `Ndebanye ụgbọ elu m`** ("my flight bookings"): check the verb choice for "bookings".
- **Yoruba `Àwọn ìwé ìfiṣura ọkọ̀ òfúrufú mi`** ("my flight bookings"): long; check the word order and the plural marker.
- **Swahili `Tafuta ndege`** ("search flights"): check whether "search for planes" is the intended sense.
- **Nigerian Pidgin `My flight booking dem`** ("my flight bookings"): check the plural marker `dem` in a navigation label.
- **Arabic `الدفع للرحلة`** ("flight checkout"): check that it means checkout and not just "payment".
- **Spanish `Pago del vuelo`** and **French `Paiement du vol`** ("flight checkout"): check against the product's own checkout wording elsewhere in each language.

**Copy structure reminder:** the flight labels match the English keys exactly (for example `Search flights`), because the matcher is an exact-match lookup. A reviewer who changes the wording of an English key must also change the key in `en.ts` and every language file, or the build will fail.

### Translation review table

| Language | Code | English key | Translation as shipped | Native reviewer decision |
|---|---|---|---|---|
| Arabic | ar | Search flights | ابحث عن الرحلات | [ ] OK  [ ] Correct to: ________ |
| Arabic | ar | Flight checkout | الدفع للرحلة | [ ] OK  [ ] Correct to: ________ |
| Arabic | ar | My flight bookings | حجوزات رحلاتي | [ ] OK  [ ] Correct to: ________ |
| German | de | Search flights | Flüge suchen | [ ] OK  [ ] Correct to: ________ |
| German | de | Flight checkout | Flugbuchung abschließen | [ ] OK  [ ] Correct to: ________ |
| German | de | My flight bookings | Meine Flugbuchungen | [ ] OK  [ ] Correct to: ________ |
| English (source) | en | Search flights | (source key, no translation) | [ ] OK  [ ] Correct to: ________ |
| English (source) | en | Flight checkout | (source key, no translation) | [ ] OK  [ ] Correct to: ________ |
| English (source) | en | My flight bookings | (source key, no translation) | [ ] OK  [ ] Correct to: ________ |
| Spanish | es | Search flights | Buscar vuelos | [ ] OK  [ ] Correct to: ________ |
| Spanish | es | Flight checkout | Pago del vuelo | [ ] OK  [ ] Correct to: ________ |
| Spanish | es | My flight bookings | Mis reservas de vuelo | [ ] OK  [ ] Correct to: ________ |
| French | fr | Search flights | Rechercher des vols | [ ] OK  [ ] Correct to: ________ |
| French | fr | Flight checkout | Paiement du vol | [ ] OK  [ ] Correct to: ________ |
| French | fr | My flight bookings | Mes réservations de vol | [ ] OK  [ ] Correct to: ________ |
| Hausa | ha | Search flights | Bincika jiragen sama | [ ] OK  [ ] Correct to: ________ |
| Hausa | ha | Flight checkout | Biyan kuɗin jirgi | [ ] OK  [ ] Correct to: ________ |
| Hausa | ha | My flight bookings | Ajiyar jiragena | [ ] OK  [ ] Correct to: ________ |
| Igbo | ig | Search flights | Chọọ ụgbọ elu | [ ] OK  [ ] Correct to: ________ |
| Igbo | ig | Flight checkout | Ịkwụ ụgwọ ụgbọ elu | [ ] OK  [ ] Correct to: ________ |
| Igbo | ig | My flight bookings | Ndebanye ụgbọ elu m | [ ] OK  [ ] Correct to: ________ |
| Nigerian Pidgin | pcm | Search flights | Find flight tickets | [ ] OK  [ ] Correct to: ________ |
| Nigerian Pidgin | pcm | Flight checkout | Pay for flight | [ ] OK  [ ] Correct to: ________ |
| Nigerian Pidgin | pcm | My flight bookings | My flight booking dem | [ ] OK  [ ] Correct to: ________ |
| Portuguese | pt | Search flights | Pesquisar voos | [ ] OK  [ ] Correct to: ________ |
| Portuguese | pt | Flight checkout | Pagamento do voo | [ ] OK  [ ] Correct to: ________ |
| Portuguese | pt | My flight bookings | Minhas reservas de voo | [ ] OK  [ ] Correct to: ________ |
| Swahili | sw | Search flights | Tafuta ndege | [ ] OK  [ ] Correct to: ________ |
| Swahili | sw | Flight checkout | Malipo ya safari ya ndege | [ ] OK  [ ] Correct to: ________ |
| Swahili | sw | My flight bookings | Uhifadhi wangu wa ndege | [ ] OK  [ ] Correct to: ________ |
| Yoruba | yo | Search flights | Wá ọkọ̀ òfúrufú | [ ] OK  [ ] Correct to: ________ |
| Yoruba | yo | Flight checkout | Ìsanwó ọkọ̀ òfúrufú | [ ] OK  [ ] Correct to: ________ |
| Yoruba | yo | My flight bookings | Àwọn ìwé ìfiṣura ọkọ̀ òfúrufú mi | [ ] OK  [ ] Correct to: ________ |
| Chinese (Simplified) | zh | Search flights | 搜索航班 | [ ] OK  [ ] Correct to: ________ |
| Chinese (Simplified) | zh | Flight checkout | 航班结账 | [ ] OK  [ ] Correct to: ________ |
| Chinese (Simplified) | zh | My flight bookings | 我的航班预订 | [ ] OK  [ ] Correct to: ________ |

## Owner decision for this file

| Item | Decision | Owner | Date |
|---|---|---|---|
| Footer `/food` hide rule | Keep (recommended; update its comment) / Revert | | |
| Flight-label translations | Approve after native review / Hold | | |
| Native reviewer for each language | Name | | |
