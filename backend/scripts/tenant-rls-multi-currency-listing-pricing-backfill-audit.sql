-- Multi-currency listing pricing — legacy tenant-attribution audit.
-- listing_prices rows carry the listing's tenant: recordListingPrice stamps
-- tenant_id from the ambient request context inside the writer's transaction.
-- The versioned conversion history is append-only per listing price change.
SELECT 'listing_prices' AS table_name;
