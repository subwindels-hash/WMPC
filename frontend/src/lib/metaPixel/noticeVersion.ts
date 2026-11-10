// ============================================================
// WMPC — Meta Pixel: version of the consent notice
//
// The notice is the wording a person agrees to: the prompt in
// components/marketing/MetaPixel.tsx and the Privacy Policy section
// "Advertising measurement" (app/privacy/page.tsx). Every recorded choice —
// on the device and in the Consent Center — is stamped with this number.
//
// Raise it, together with META_PIXEL_CONSENT_POLICY_VERSION in
// backend/src/services/metaPixel.service.ts, whenever that wording changes in
// substance (what is shared, with whom, for which actions, for how long).
// Choices made under an older version stop counting and everyone is asked
// again. A change of layout or a corrected typo does not need a new version.
// ============================================================

export const MARKETING_CONSENT_NOTICE_VERSION = 1;
