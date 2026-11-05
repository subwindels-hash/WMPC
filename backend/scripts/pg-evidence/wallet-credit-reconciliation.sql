-- READ-ONLY historical wallet-credit reconciliation investigation.
-- Finds legacy DELIVERY_EARNING wallet credits (written by the removed
-- legacy DELIVERED status path, reference 'DEL-<orderId>') whose order has
-- no OTP-verified delivery (proof_of_delivery.otp_verified_at) on any of
-- its shipments. These are candidates for manual finance review.
-- This script NEVER modifies data. Run inside a read-only transaction.
BEGIN TRANSACTION READ ONLY;

SELECT wl.id AS ledger_id, wl.wallet_id, w.user_id AS driver_user_id,
       wl.amount, wl.reference, wl.created_at, wl.related_entity_id AS order_id
FROM wallet_ledger wl
JOIN wallets w ON w.id = wl.wallet_id
WHERE wl.category = 'DELIVERY_EARNING'
  AND wl.type = 'CREDIT'
  AND NOT EXISTS (
    SELECT 1 FROM shipments s
    JOIN proof_of_delivery pod ON pod.shipment_id = s.id
    WHERE s.order_id = wl.related_entity_id
      AND pod.otp_verified_at IS NOT NULL
  )
ORDER BY wl.created_at;

SELECT count(*) AS suspect_credits, COALESCE(sum(amount),0) AS suspect_total
FROM wallet_ledger wl
WHERE wl.category = 'DELIVERY_EARNING' AND wl.type = 'CREDIT'
  AND NOT EXISTS (
    SELECT 1 FROM shipments s
    JOIN proof_of_delivery pod ON pod.shipment_id = s.id
    WHERE s.order_id = wl.related_entity_id AND pod.otp_verified_at IS NOT NULL
  );

COMMIT;
