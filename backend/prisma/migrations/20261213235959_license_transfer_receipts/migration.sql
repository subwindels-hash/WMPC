-- Retention cleanup may delete expired receipts, but a request can never be
-- rebound to a later holder or a non-ownership change sequence.
CREATE TRIGGER preserve_request_epoch BEFORE UPDATE ON license_requests
 FOR EACH ROW EXECUTE FUNCTION license_guard_history();
