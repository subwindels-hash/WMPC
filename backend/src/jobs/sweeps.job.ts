import { sweepAbandonedCarts } from '../services/cartRecovery.service.js';
import { sweepOutOfStock } from '../services/autoDelete.service.js';
import { dispatchDueReports } from '../services/biReporting.service.js';

// ============================================================
// Session 11 — Full Platform Integration (Steps 111–112)
// Automated sweep schedulers. Previously the abandoned-cart recovery
// (Step 95) and auto-delete out-of-stock (Step 91) sweeps only fired via
// manual admin POST endpoints — nothing ran them on a cadence. These
// schedulers invoke the SAME existing services (no duplication) on the
// documented intervals: cart reminders every 30 min (the spec's 1h/24h/72h
// cadence is enforced inside sweepAbandonedCarts by the reminder timestamps),
// auto-delete hourly. Same pattern as the escrow-release/fraud-scan loops.
// ============================================================

export function startSweepSchedulers(): void {
  // Unverified registration expiry: one pass at startup, then at least daily.
  const cleanupUnverified = () => import('../services/auth.service.js')
    .then(({ cleanupExpiredUnverifiedAccounts }) => cleanupExpiredUnverifiedAccounts())
    .catch(() => console.error('[sweep] unverified account cleanup failed'));
  void cleanupUnverified();
  setInterval(() => { void cleanupUnverified(); }, 24 * 60 * 60 * 1000).unref();

  let capturing=false;
  setInterval(async()=>{
    if(capturing||!process.env.LICENSE_HISTORY_V1)return;
    capturing=true;
    try{await (await import('../services/licenseReport.service.js')).captureDaily();}
    catch{console.error('[sweep] license history capture failed');}
    finally{capturing=false;}
  },15*60_000).unref();
  setInterval(()=>{
    import('../services/licenseMandate.service.js').then(({sweep})=>sweep())
      .catch(()=>console.error('[sweep] support mandate sweep failed'));
  },60000).unref();
  setInterval(()=>{
    import('../services/licenseNotice.service.js').then(({sweepLicenseNotices})=>sweepLicenseNotices())
      .catch(()=>console.error('[sweep] licensing notice sweep failed'));
  },60000).unref();
  setInterval(() => {
    import('../services/licenseWebhook.service.js').then(({ sweepLicenseWebhooks }) => sweepLicenseWebhooks())
      .catch(() => console.error('[sweep] licensing webhook sweep failed'));
  }, 60000).unref();
  // Abandoned-cart recovery — every 30 minutes. Idempotent per cart (the
  // reminder_*_sent_at claim makes re-runs no-ops).
  setInterval(() => {
    sweepAbandonedCarts().catch((err) =>
      console.error('[sweep] abandoned-cart sweep failed:', (err as Error).message)
    );
  }, 30 * 60 * 1000).unref();

  // Auto-delete out-of-stock — hourly. No-op when the super-admin duration
  // setting is 0 (disabled).
  setInterval(() => {
    sweepOutOfStock().catch((err) =>
      console.error('[sweep] out-of-stock sweep failed:', (err as Error).message)
    );
  }, 60 * 60 * 1000).unref();

  // Session 15 Deep Batch 2 — scheduled BI report dispatch (Step 138 v4.7).
  // Every 15 minutes, due daily/weekly/monthly reports are generated +
  // delivered via the notification queue. Exactly-once per report via the
  // next_run_at claim inside dispatchDueReports.
  setInterval(() => {
    dispatchDueReports().catch((err) =>
      console.error('[sweep] scheduled-report dispatch failed:', (err as Error).message)
    );
  }, 15 * 60 * 1000).unref();

  // Session 16 Deep Batch 2 — auto-expire APPROVED temporary elevations past
  // their expiry (Step 146). Hourly; guarded updateMany (idempotent).
  setInterval(() => {
    import('../services/enterpriseIAM.service.js').then(({ expireOverdueElevations }) =>
      expireOverdueElevations().catch((err: Error) =>
        console.error('[sweep] elevation expiry failed:', err.message)
      )
    ).catch(() => undefined);
  }, 60 * 60 * 1000).unref();

  console.log('[SweepSchedulers] cart-recovery (30m) + auto-delete (60m) + scheduled-reports (15m) + elevation-expiry (60m) loops started');

  // Session 35 — Provider health-rollup scheduler (carried item #2)
  // Runs every 15 minutes. Uses the existing listHealth + mergeHealthIntoAccounts
  // logic. Currently returns the latest snapshot (lightweight).
  setInterval(() => {
    import('../services/paymentExecution.service.js')
      .then(({ runProviderHealthRollup }) =>
        runProviderHealthRollup().catch((err: Error) =>
          console.error('[sweep] provider-health-rollup failed:', err.message)
        )
      )
      .catch(() => undefined);
  }, 15 * 60 * 1000).unref();

  // Nigerian Services provider reconciliation — every 5 minutes. Only due,
  // non-terminal orders are polled; provider-specific backoff is persisted on
  // the order so restarts and multiple workers remain safe.
  setInterval(() => {
    import('../services/nigerianService.service.js')
      .then(({ runServiceReconciliationSweep }) =>
        runServiceReconciliationSweep({ limit: 100 }).catch((err: Error) =>
          console.error('[sweep] Nigerian-service reconciliation failed:', err.message)
        )
      )
      .catch(() => undefined);
  }, 5 * 60 * 1000).unref();

  console.log('[SweepSchedulers] provider-health-rollup (15m) + Nigerian-service reconciliation (5m) added');

  // SMM panel order-status sweep — every 2 minutes. This is the WMPC
  // replacement for the legacy SmartPanel `cron/status` job: only due,
  // non-terminal orders with a provider order id are polled, and the
  // per-order exponential backoff (next_sync_at) is persisted so restarts and
  // multiple workers stay safe. Provider cancellations refund the wallet and
  // partial deliveries issue a pro-rata credit inside the sync.
  setInterval(() => {
    import('../services/smmPanel.service.js')
      .then(({ runSmmStatusSweep }) =>
        runSmmStatusSweep({ limit: 100 })
          .then((result) => { if (result.synced > 0) console.log(`[sweep] SMM status: ${result.synced} order(s) synced`); })
          .catch((err: Error) => console.error('[sweep] SMM status sync failed:', err.message))
      )
      .catch(() => undefined);
  }, 2 * 60 * 1000).unref();

  // Nigerian-services provider health rollup — every 15 minutes. Turns real
  // order outcomes into ProviderHealthMetric rows, which the payment router
  // (smartProviderScore) and the alert dashboard already read. Before this
  // the table had no writer for these providers, so their health was
  // permanently the 95/99 defaults.
  setInterval(() => {
    import('../services/nigerianService.service.js')
      .then(({ runNigerianProviderHealthRollup }) =>
        runNigerianProviderHealthRollup({ windowMinutes: 60 })
          .then((result) => { if (result.providers > 0) console.log(`[sweep] NG provider health: ${result.providers} provider(s) rolled up`); })
          .catch((err: Error) => console.error('[sweep] NG provider health rollup failed:', err.message))
      )
      .catch(() => undefined);
  }, 15 * 60 * 1000).unref();

  // SMM subscription sweep — every 5 minutes. Places one order per due
  // subscription through the normal order path; the run index is part of the
  // idempotency key so a replayed sweep cannot double-charge a run.
  setInterval(() => {
    import('../services/smmPanel.service.js')
      .then(({ runSmmSubscriptionSweep }) =>
        runSmmSubscriptionSweep({ limit: 50 })
          .then((result) => { if (result.ordered > 0) console.log(`[sweep] SMM subscriptions: ${result.ordered} order(s) placed`); })
          .catch((err: Error) => console.error('[sweep] SMM subscription sweep failed:', err.message))
      )
      .catch(() => undefined);
  }, 5 * 60 * 1000).unref();

  // SMM average completion time — hourly. Recomputes avg_time_seconds per
  // service from recently completed orders (services without enough samples
  // keep a NULL average rather than showing an invented figure).
  setInterval(() => {
    import('../services/smmPanel.service.js')
      .then(({ runSmmAvgTimeSweep }) =>
        runSmmAvgTimeSweep()
          .then((result) => { if (result.updated > 0) console.log(`[sweep] SMM avg time: ${result.updated} service(s) updated`); })
          .catch((err: Error) => console.error('[sweep] SMM avg-time sweep failed:', err.message))
      )
      .catch(() => undefined);
  }, 60 * 60 * 1000).unref();

  // NOTE: everything below this point used to sit OUTSIDE this function. A
  // stray `}` closed startSweepSchedulers() early, so these five schedulers
  // ran at module-import time instead — starting on any import, and bypassing
  // the `NODE_ENV !== 'test'` guard in src/index.ts that is supposed to keep
  // background work out of the test process. Keep them inside the function.

  // Campaign and promotion scheduler — every 5 minutes.
  // Delegates to runCampaignDispatcher() rather than re-implementing the pair.
  // campaignDispatcher.job.ts existed with an identical body but nothing ever
  // called its startCampaignDispatcher(), so it was dead code shadowing this
  // block. Routing through it keeps one definition of "activate campaigns and
  // promotions" instead of two that can drift apart.
  setInterval(() => {
    import('./campaignDispatcher.job.js')
      .then(({ runCampaignDispatcher }) => runCampaignDispatcher())
      .catch((err: Error) => console.error('[sweep] campaign/promotion dispatch failed:', err.message));
  }, 5 * 60 * 1000).unref();

  // Session 35 — WMPC Gift Card expiry reminders: one notification per card
  // per configured window (guarded claim in the service).
  setInterval(() => {
    import('../services/giftCardCardData.service.js')
      .then(({ sendExpiryReminders }) =>
        sendExpiryReminders()
          .then((n) => { if (n > 0) console.log(`[sweep] gift-card expiry reminders: ${n} sent`); })
          .catch((err: Error) => console.error('[sweep] gift-card expiry reminders failed:', err.message))
      )
      .catch(() => undefined);
  }, 6 * 60 * 60 * 1000).unref();

  // Session 35 — WMPC Gift Card Merchant Network sweeps: authorization
  // expiry (60s) + webhook delivery with backoff (30s). Idempotent re-runs.
  import('../services/giftCardMerchantApi.service.js').then(({ expireAuthorizationsSweep, processWebhookQueue }) => {
    setInterval(() => {
      expireAuthorizationsSweep()
        .then((n) => { if (n > 0) console.log(`[sweep] gift-card merchant: ${n} authorization hold(s) expired`); })
        .catch((err: Error) => console.error('[sweep] gift-card authorization expiry failed:', err.message));
    }, 60 * 1000).unref();
    setInterval(() => {
      processWebhookQueue()
        .then((n) => { if (n > 0) console.log(`[sweep] gift-card merchant: ${n} webhook delivery attempt(s)`); })
        .catch((err: Error) => console.error('[sweep] gift-card webhook delivery failed:', err.message));
    }, 30 * 1000).unref();
  }).catch(() => undefined);

  // Public Gift Card API — retry developer webhook deliveries that are due
  // (exponential backoff: 1m → 24h, 8 attempts, then DEAD). Idempotent.
  setInterval(() => {
    import('../services/giftCardWebhook.service.js')
      .then(({ retryDueWebhookDeliveries }) =>
        retryDueWebhookDeliveries()
          .then((r) => { if (r.attempted > 0) console.log(`[sweep] developer webhooks: ${r.delivered}/${r.attempted} retried delivery(ies) succeeded`); })
          .catch((err: Error) => console.error('[sweep] developer webhook retry failed:', err.message))
      )
      .catch(() => undefined);
  }, 60 * 1000).unref();

  // Session 35 — WMPC Gift Card expiration sweep: ACTIVE cards past their
  // expires_at become EXPIRED and their merchant holds are released. Every
  // payment path ALSO checks expiration per-request, so no card is usable
  // between sweeps (§22).
  setInterval(() => {
    import('../services/giftCardCardData.service.js')
      .then(({ expireGiftCardsSweep }) =>
        expireGiftCardsSweep()
          .then((n) => { if (n > 0) console.log(`[sweep] gift-card expiry: ${n} card(s) expired`); })
          .catch((err: Error) => console.error('[sweep] gift-card expiry failed:', err.message))
      )
      .catch(() => undefined);
  }, 5 * 60 * 1000).unref();

  // Session 38 — third-party gift-card/provider payout reconciliation. Every
  // durable status and hold lives in PostgreSQL, so this guarded sweep resumes
  // safely after worker restarts and never credits from verification alone.
  let tradingSweepRunning = false;
  setInterval(() => {
    if (tradingSweepRunning) return;
    tradingSweepRunning = true;
    import('../services/giftCardTrading/reconciliation.service.js')
      .then(({ runGiftCardTradingReconciliationSweep }) =>
        runGiftCardTradingReconciliationSweep(100)
          .then((result) => {
            if (result.candidates > 0 || result.expiredQuotes > 0 || result.payoutReconciliation.checked > 0) {
              console.log(`[sweep] gift-card trading: candidates=${result.candidates} polled=${result.polled} quote-expiry=${result.expiredQuotes} failed=${result.failed}`);
            }
          })
          .catch((err: Error) => console.error('[sweep] gift-card trading reconciliation failed:', err.message))
          .finally(() => { tradingSweepRunning = false; })
      )
      .catch((err: Error) => {
        tradingSweepRunning = false;
        console.error('[sweep] gift-card trading reconciliation unavailable:', err.message);
      });
  }, 60 * 1000).unref();

  // Pharmacy & Healthcare (2026-10-25) — regulatory expiry sweep, hourly.
  // Expired licences downgrade the provider and suspend its listings; expired
  // batches stop being sellable; retention-expired prescription payloads are
  // destroyed. All three operations are guarded/idempotent, so a restart or a
  // duplicate tick cannot double-apply anything.
  let healthcareSweepRunning = false;
  setInterval(() => {
    if (healthcareSweepRunning) return;
    healthcareSweepRunning = true;
    import('../services/healthcare/healthcareProvider.service.js')
      .then(async ({ sweepHealthcareLicences }) => {
        const licences = await sweepHealthcareLicences();
        const { sweepMedicineBatches } = await import('../services/healthcare/healthcareCatalogue.service.js');
        const batches = await sweepMedicineBatches();
        const { sweepPrescriptionRetention } = await import('../services/healthcare/prescription.service.js');
        const retention = await sweepPrescriptionRetention();
        if (licences.credentialsExpired || licences.providersSuspended || batches.listingsSuspended || retention.purged) {
          console.log(
            `[sweep] healthcare: licences-expired=${licences.credentialsExpired} providers-suspended=${licences.providersSuspended} `
            + `batches-expired=${batches.batchesExpired} listings-suspended=${batches.listingsSuspended} prescriptions-purged=${retention.purged}`,
          );
        }
      })
      .catch((err: Error) => console.error('[sweep] healthcare compliance sweep failed:', err.message))
      .finally(() => { healthcareSweepRunning = false; });
  }, 60 * 60 * 1000).unref();
  // WMPC Gift Cards (2026-10-26) — exchange-rate refresh + denomination ladder
  // re-derivation, hourly. Rates are re-fetched from the configured provider;
  // the ladder is rewritten ONLY when the rate has moved past the configured
  // threshold, so a small tick cannot churn the catalogue or the checkout
  // products. A failed refresh changes nothing: no rate is ever invented and no
  // ladder is ever re-priced from a stale number.
  let giftCardFxSweepRunning = false;
  setInterval(() => {
    if (giftCardFxSweepRunning) return;
    giftCardFxSweepRunning = true;
    import('../services/giftCardFx.service.js')
      .then(async ({ refreshGiftCardFxRates }) => {
        const sync = await refreshGiftCardFxRates('scheduled:gift-card-fx');
        const { refreshGiftCardDenominationLadders } = await import('../services/giftCardCatalog.service.js');
        const report = await refreshGiftCardDenominationLadders({});
        const refreshed = report.currencies.filter((c) => c.status === 'REFRESHED');
        if (sync.status !== 'SUCCESS' || refreshed.length > 0) {
          console.log(
            `[sweep] gift-card fx: sync=${sync.status} rates=${sync.ratesUpdated} `
            + `ladders-refreshed=${refreshed.map((c) => c.currency).join(',') || 'none'}`,
          );
        }
      })
      .catch((err: Error) => console.error('[sweep] gift-card fx refresh failed:', err.message))
      .finally(() => { giftCardFxSweepRunning = false; });
  }, 60 * 60 * 1000).unref();

  // Vendor invoicing (2026-10-27) — invoice-payment recovery, hourly. A
  // verified gateway payment is recorded SUCCESS before the invoice balance is
  // updated; if that update fails (RLS, a concurrent edit, a rollback) the
  // customer has paid and the invoice still shows SENT. The recovery sweep
  // re-applies every SUCCESS invoice transaction with no applied-payment event;
  // the event claim makes the retry exactly-once, so racing the webhook is safe.
  let invoicePaymentReconcileRunning = false;
  setInterval(() => {
    if (invoicePaymentReconcileRunning) return;
    invoicePaymentReconcileRunning = true;
    import('../services/invoices/invoice.service.js')
      .then(({ reconcileInvoicePayments }) =>
        reconcileInvoicePayments()
          .then((result) => {
            if (result.applied > 0 || result.failed > 0) {
              console.log(`[sweep] invoice payments reconciled: applied=${result.applied} failed=${result.failed} scanned=${result.scanned}`);
            }
          })
          .catch((err: Error) => console.error('[sweep] invoice payment reconciliation failed:', err.message))
      )
      .catch((err: Error) => console.error('[sweep] invoice payment reconciliation unavailable:', err.message))
      .finally(() => { invoicePaymentReconcileRunning = false; });
  }, 60 * 60 * 1000).unref();

  // Vendor invoicing (2026-10-27) — overdue receivables, hourly. Invoices past
  // their due date move SENT/VIEWED/PARTIALLY_PAID -> OVERDUE and both parties
  // are reminded once. Nothing wrote the OVERDUE state before this sweep, so
  // due_date / overdue_notified_at were dead columns and a vendor's "overdue"
  // filter could never match. The transition is a guarded updateMany, so a
  // restart, a duplicate tick or two workers cannot double-notify.
  let invoiceOverdueSweepRunning = false;
  setInterval(() => {
    if (invoiceOverdueSweepRunning) return;
    invoiceOverdueSweepRunning = true;
    import('../services/invoices/invoice.service.js')
      .then(({ markOverdueInvoices }) =>
        markOverdueInvoices()
          .then((result) => { if (result.marked > 0) console.log(`[sweep] invoices overdue: ${result.marked} marked, ${result.notified} vendor notice(s)`); })
          .catch((err: Error) => console.error('[sweep] invoice overdue sweep failed:', err.message))
      )
      .catch((err: Error) => console.error('[sweep] invoice overdue sweep unavailable:', err.message))
      .finally(() => { invoiceOverdueSweepRunning = false; });
  }, 60 * 60 * 1000).unref();

  // Website content indexing, scheduled-publish promotion & failed-op retry —
  // every 2 minutes (plus non-blocking startup reconciliation). Promotes due
  // scheduled BlogPost and BuilderDocument items into SearchIndex, deactivates
  // future-rescheduled items, drains due failed indexing retries, and runs a
  // cold-boot / 6-hour full website reconciliation when lastFullReindexAt is stale.
  const triggerWebsiteContentSweep = () => {
    import('../services/websiteContentIndex.service.js')
      .then(({ runWebsiteContentSyncSweep }) =>
        runWebsiteContentSyncSweep({ minSweepIntervalMs: 90_000 })
          .then((res) => {
            if (
              res.fullReindexRan ||
              res.overlayIndexed > 0 ||
              res.scheduled.promoted > 0 ||
              res.scheduled.deactivated > 0 ||
              res.retried.succeeded > 0
            ) {
              console.log(
                `[sweep] website-content sync: fullReindex=${res.fullReindexRan} overlay=${res.overlayIndexed} promoted=${res.scheduled.promoted} deactivated=${res.scheduled.deactivated} retried=${res.retried.succeeded}`,
              );
            }
          })
          .catch((err: Error) => console.error('[sweep] website-content sync failed:', err.message))
      )
      .catch((err: Error) => console.error('[sweep] website-content sync unavailable:', err.message));
  };
  if (process.env.KNOWLEDGE_SYNC_QUEUE === 'true') {
    // The repeatable BullMQ job owns the cadence in queue mode (jobs/knowledgeSync.job.ts).
    // Both paths call the same lease-guarded sweep, but scheduling twice would
    // just make the second caller return `skipped` on every tick.
    console.log('[SweepSchedulers] website-content sync delegated to the wmpc-knowledge-sync queue');
  } else {
    setTimeout(triggerWebsiteContentSweep, 5_000).unref();
    setInterval(triggerWebsiteContentSweep, 2 * 60 * 1000).unref();
    console.log('[SweepSchedulers] website-content sync (2m cadence, 6h full reconciliation) added');
  }

  // Visitor Intelligence — three bounded loops behind the monitoring
  // dashboards (see visitorTracking.service.ts):
  //   • expiry (60s): sessions past the configured inactivity timeout flip
  //     to OFFLINE so Who's Online never shows an abandoned tab;
  //   • rollup (5m): today's + yesterday's daily row is RECOMPUTED from the
  //     source tables (idempotent, self-healing — counters can only be
  //     replaced by the exact same numbers, never inflated);
  //   • retention (24h): rows older than the configured retention window
  //     are deleted, bounded to 7–730 days by the config CHECK constraint.
  setInterval(() => {
    import('../services/visitorTracking.service.js')
      .then(({ resolveTrackingConfig, expireStaleVisitorSessions }) =>
        resolveTrackingConfig(null)
          .then((config) => expireStaleVisitorSessions(config.session_timeout_seconds))
          .then((n) => { if (n > 0) console.log(`[sweep] visitor sessions expired: ${n}`); })
          .catch((err: Error) => console.error('[sweep] visitor session expiry failed:', err.message))
      )
      .catch(() => undefined);
  }, 60 * 1000).unref();

  setInterval(() => {
    import('../services/visitorTracking.service.js')
      .then(({ rollupVisitorDaily, startOfDay }) => {
        const today = startOfDay(new Date());
        return rollupVisitorDaily(today).then(() =>
          rollupVisitorDaily(new Date(today.getTime() - 24 * 60 * 60 * 1000)),
        );
      })
      .catch((err: Error) => console.error('[sweep] visitor rollup failed:', err.message));
  }, 5 * 60 * 1000).unref();

  setInterval(() => {
    import('../services/visitorTracking.service.js')
      .then(({ resolveTrackingConfig, purgeExpiredVisitorData }) =>
        resolveTrackingConfig(null)
          .then((config) => purgeExpiredVisitorData(config.retention_days))
          .then((n) => { if (n > 0) console.log(`[sweep] visitor retention purge: ${n} session(s) removed`); })
          .catch((err: Error) => console.error('[sweep] visitor retention purge failed:', err.message))
      )
      .catch(() => undefined);
  }, 24 * 60 * 60 * 1000).unref();

  console.log('[SweepSchedulers] visitor-intelligence expiry (60s) + rollup (5m) + retention (24h) added');

  // Visual-index self-healing backfill — first pass 20s after boot, then
  // every 5 minutes. Cover images are hashed post-commit on product
  // create/update, but catalogue rows written outside the product service
  // (seeds, fixtures, bulk imports) never fire that hook, and a cover fetch
  // that failed once used to leave a permanent hole. Either case made every
  // image-search surface report "no product images are indexed yet" until an
  // administrator ran POST /search/image/reindex by hand. This sweep hashes
  // only the MISSING covers (bounded per pass) so coverage converges on its
  // own — the honest "nothing is indexed" state cannot persist.
  let visualBackfillRunning = false;
  const triggerVisualBackfill = async () => {
    if (visualBackfillRunning) return;
    visualBackfillRunning = true;
    try {
      const { backfillMissingProductImages } = await import('../services/imageSearch.service.js');
      const result = await backfillMissingProductImages({ limit: 40 });
      if (result.indexed > 0) {
        console.log(`[sweep] visual-index backfill: ${result.indexed} cover(s) hashed, ${result.remaining} still missing`);
      }
    } catch (err) {
      console.error('[sweep] visual-index backfill failed:', (err as Error).message);
    } finally {
      visualBackfillRunning = false;
    }
  };
  setTimeout(() => { void triggerVisualBackfill(); }, 20 * 1000).unref();
  setInterval(() => { void triggerVisualBackfill(); }, 5 * 60 * 1000).unref();
  console.log('[SweepSchedulers] visual-index backfill (5m cadence, first pass 20s after boot) added');
}
