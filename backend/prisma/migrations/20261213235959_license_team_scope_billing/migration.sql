-- A reviewer gets one named scope, never a combination of technical and
-- financial grants. The existing seat_scope_guard binds it to the invite.
ALTER TABLE license_changes DROP CONSTRAINT seat_scope_shape,
 ADD CONSTRAINT seat_scope_shape CHECK (seat_scope IS NULL OR
   (seat_scope IN ('TEST_ADMIN','BILLING_REVIEW') AND seat_contract IS NOT NULL));
