#!/usr/bin/env python3
"""Inject the Gift Card Public API operations into the reviewed public API
reference (frontend/src/lib/public-api-reference.json). Synthetic examples
only — no real keys, card codes, or customer data."""
import json

PATH = 'src/lib/public-api-reference.json'
d = json.load(open(PATH))

d['components']['securitySchemes']['developerApiKey'] = {
    'type': 'http',
    'scheme': 'bearer',
    'bearerFormat': 'wmck_',
    'description': 'Server-to-server API key (Authorization: Bearer wmck_… or X-API-Key: wmck_…). Sandbox and production keys are separate credentials; a sandbox key can never reach production records. Secrets are shown once at creation or rotation.',
}

tag_names = [t['name'] for t in d['tags']]
if 'Gift Cards (developer API)' not in tag_names:
    d['tags'].append({'name': 'Gift Cards (developer API)', 'description': 'External developer integration with the authoritative WMPC gift-card system. Scoped API keys, idempotent financial operations, signed webhooks.'})
if 'Developer API' not in tag_names:
    d['tags'].append({'name': 'Developer API', 'description': 'Developer identity, credentials and usage.'})

KEY = [{'developerApiKey': []}]

def card_props():
    return {
        'id': {'type': 'integer', 'description': 'Internal card id (safe to store).'},
        'card_number': {'type': 'string', 'nullable': True, 'description': 'Public serial (WMPC-GC-…). Safe to display. The private card code is never returned by this API.'},
        'status': {'type': 'string', 'enum': ['ACTIVE', 'REDEEMED', 'EXPIRED', 'REVOKED', 'SUSPENDED', 'UNACTIVATED']},
        'amount': {'type': 'number', 'description': 'Face + reloaded value (decimal-safe string in transit).'},
        'balance': {'type': 'number', 'description': 'Remaining redeemable balance.'},
        'redeemed_amount': {'type': 'number'},
        'currency': {'type': 'string', 'example': 'NGN'},
        'environment': {'type': 'string', 'enum': ['SANDBOX', 'PRODUCTION']},
        'issued_at': {'type': 'string', 'nullable': True},
        'expires_at': {'type': 'string', 'nullable': True},
        'activated_at': {'type': 'string', 'nullable': True},
        'redeemed_at': {'type': 'string', 'nullable': True},
        'created_at': {'type': 'string'},
    }

RATE_HEADERS = {
    'RateLimit-Limit': {'description': 'Requests per minute allowed for this credential.', 'schema': {'type': 'string'}},
    'RateLimit-Remaining': {'description': 'Remaining requests in the current window.', 'schema': {'type': 'string'}},
    'RateLimit-Reset': {'description': 'Seconds until the window resets.', 'schema': {'type': 'string'}},
    'Retry-After': {'description': 'On 429 responses, seconds before retrying.', 'schema': {'type': 'string'}},
}

def envelope(data_props, example, description):
    return {
        'description': description,
        'headers': RATE_HEADERS,
        'content': {'application/json': {
            'schema': {'type': 'object', 'required': ['success', 'data'],
                       'properties': {'success': {'const': True}, 'data': data_props}},
            'example': {'success': True, 'data': example},
        }},
    }

def error_response(code_desc):
    return {
        'description': code_desc,
        'content': {'application/json': {
            'schema': {'type': 'object', 'properties': {'success': {'const': False}, 'error': {'type': 'object', 'properties': {'code': {'type': 'string'}, 'message': {'type': 'string'}}}}},
            'example': {'success': False, 'error': {'code': 'GIFT_CARD_EXPIRED', 'message': 'Gift card has expired'}},
        }},
    }

IDEMPOTENCY_PARAM = {
    'name': 'Idempotency-Key', 'in': 'header', 'required': True,
    'description': 'Unique key (8–128 chars of [A-Za-z0-9._:-]) per logical operation. Identical retries return the original response; a reused key with a different body is rejected with 422. Required on issuance and redemption.',
    'schema': {'type': 'string'},
}
ENV_PARAM = {
    'name': 'X-WMPC-Environment', 'in': 'header', 'required': False,
    'description': 'sandbox | production — optional narrowing. A sandbox credential is always rejected for production resources.',
    'schema': {'type': 'string'},
}

CARD_EXAMPLE = {
    'id': 4125, 'card_number': 'WMPC-GC-9717-4425-8830', 'status': 'ACTIVE',
    'amount': 25000, 'balance': 25000, 'redeemed_amount': 0, 'currency': 'NGN',
    'environment': 'SANDBOX', 'issued_at': '2026-10-23T10:15:00.000Z', 'expires_at': '2027-10-23T10:15:00.000Z',
    'activated_at': '2026-10-23T10:15:00.000Z', 'redeemed_at': None, 'created_at': '2026-10-23T10:15:00.000Z',
}

d['paths']['/api/v1/gift-cards'] = {
    'post': {
        'operationId': 'giftCards_issue',
        'tags': ['Gift Cards (developer API)'],
        'summary': 'Issue a gift card',
        'description': 'Creates and activates a gift card in the authoritative WMPC system (same records as the marketplace). Sandbox keys create SANDBOX cards that never affect production balances. Requires the gift_cards:write scope and an Idempotency-Key. Face value is stored value — it is never cash and cannot be converted to money.',
        'security': KEY,
        'parameters': [IDEMPOTENCY_PARAM, ENV_PARAM],
        'requestBody': {'required': True, 'content': {'application/json': {
            'schema': {'type': 'object', 'required': ['amount'], 'properties': {
                'amount': {'type': 'number', 'minimum': 1, 'description': 'Face value in the card currency.'},
                'currency': {'type': 'string', 'example': 'NGN', 'description': '3-letter ISO code (default NGN).'},
                'recipient_email': {'type': 'string', 'format': 'email'},
                'recipient_user_id': {'type': 'integer', 'description': 'WMPC account that will own the card (optional).'},
                'expires_at': {'type': 'string', 'format': 'date-time', 'description': 'Optional explicit expiry; otherwise the admin expiration policy applies.'},
            }},
            'example': {'amount': 25000, 'currency': 'NGN', 'recipient_email': 'recipient@example.test'},
        }}},
        'responses': {
            '201': envelope({'$ref': '#/components/schemas/PublicGiftCard'} if False else card_props(), CARD_EXAMPLE,
                            'Card issued and activated. Synthetic example, not live data. The private card code is never included.'),
            '400': error_response('Validation error (INVALID_AMOUNT / INVALID_CURRENCY / INVALID_EXPIRY).'),
            '401': error_response('Invalid or revoked API key.'),
            '403': error_response('INSUFFICIENT_SCOPE or ENVIRONMENT_FORBIDDEN.'),
            '422': error_response('IDEMPOTENCY_KEY_REUSE — the Idempotency-Key was used with a different body.'),
        },
        'x-response-completeness': 'partial',
        'x-request-schema-source': 'zod (issueSchema)',
        'x-rate-limit': '60 requests/minute per credential (admin-configurable); financial calls also consume the daily quota.',
        'x-notes': 'Idempotent. Audited (gift_card_api_issued). Fires gift_card.created + gift_card.activated webhooks to the issuing developer’s subscribed endpoints.',
        'x-example-query': '',
    }
}

d['paths']['/api/v1/gift-cards/{id}'] = {
    'get': {
        'operationId': 'giftCards_get',
        'tags': ['Gift Cards (developer API)'],
        'summary': 'Retrieve a gift card’s permitted details',
        'description': 'Returns the public card view: status, balances, currency, environment and timestamps. Card codes, PINs and hashes are never returned. Requires gift_cards:read.',
        'security': KEY,
        'parameters': [
            {'name': 'id', 'in': 'path', 'required': True, 'description': 'Card id returned at issuance.', 'schema': {'type': 'integer'}},
            ENV_PARAM,
        ],
        'responses': {
            '200': envelope(card_props(), CARD_EXAMPLE, 'Permitted card details (never includes the private code).'),
            '404': error_response('Gift card not found or not visible to this credential’s environment.'),
        },
        'x-response-completeness': 'partial',
        'x-request-schema-source': 'source-reviewed',
        'x-rate-limit': '60 requests/minute per credential.',
        'x-notes': 'Cross-environment reads are refused (ENVIRONMENT_FORBIDDEN).',
        'x-example-query': '',
    }
}

d['paths']['/api/v1/gift-cards/{id}/balance'] = {
    'get': {
        'operationId': 'giftCards_balance',
        'tags': ['Gift Cards (developer API)'],
        'summary': 'Check the available balance',
        'description': 'Returns the remaining redeemable balance computed from the authoritative redemption ledger. Requires gift_cards:read.',
        'security': KEY,
        'parameters': [
            {'name': 'id', 'in': 'path', 'required': True, 'description': 'Card id.', 'schema': {'type': 'integer'}},
            ENV_PARAM,
        ],
        'responses': {
            '200': envelope(
                {'type': 'object', 'properties': {
                    'card_id': {'type': 'integer'}, 'card_number': {'type': 'string', 'nullable': True},
                    'balance': {'type': 'number'}, 'redeemed_amount': {'type': 'number'},
                    'currency': {'type': 'string'}, 'status': {'type': 'string'}, 'environment': {'type': 'string'}}},
                {'card_id': 4125, 'card_number': 'WMPC-GC-9717-4425-8830', 'balance': 12000, 'redeemed_amount': 13000, 'currency': 'NGN', 'status': 'ACTIVE', 'environment': 'SANDBOX'},
                'Current balance.'),
            '404': error_response('Gift card not found.'),
        },
        'x-response-completeness': 'partial',
        'x-request-schema-source': 'source-reviewed',
        'x-rate-limit': '60 requests/minute per credential.',
        'x-notes': 'Balance is derived from completed/partial redemptions — never a cached copy.',
        'x-example-query': '',
    }
}

d['paths']['/api/v1/gift-cards/redeem'] = {
    'post': {
        'operationId': 'giftCards_redeem',
        'tags': ['Gift Cards (developer API)'],
        'summary': 'Redeem a gift card',
        'description': 'Redeems value through the existing redemption service — the same atomic claim the marketplace uses (no duplicate redemption engine). Concurrent requests cannot double-spend; partial redemption returns status PARTIAL. Requires gift_cards:redeem and an Idempotency-Key.',
        'security': KEY,
        'parameters': [IDEMPOTENCY_PARAM, ENV_PARAM],
        'requestBody': {'required': True, 'content': {'application/json': {
            'schema': {'type': 'object', 'required': ['card_id', 'amount'], 'properties': {
                'card_id': {'type': 'integer'},
                'amount': {'type': 'number', 'minimum': 1, 'description': 'Amount to redeem (must not exceed the available balance).'},
                'pin': {'type': 'string', 'description': 'Card PIN when the card is PIN-protected.'},
                'customer_user_id': {'type': 'integer', 'description': 'WMPC account that owns the card, when the card is owned.'},
            }},
            'example': {'card_id': 4125, 'amount': 3000},
        }}},
        'responses': {
            '200': envelope(
                {'type': 'object', 'properties': {
                    'transaction_reference': {'type': 'string', 'example': 'WGC-R-MCLT9K2P-4F2011A3'},
                    'redemption_id': {'type': 'integer'},
                    'status': {'type': 'string', 'enum': ['COMPLETED', 'PARTIAL']},
                    'balance_after': {'type': 'number'}}},
                {'transaction_reference': 'WGC-R-MCLT9K2P-4F2011A3', 'redemption_id': 9011, 'status': 'PARTIAL', 'balance_after': 9000},
                'Redemption recorded. transaction_reference is unique and stable — use it for reconciliation.'),
            '400': error_response('INVALID_AMOUNT / GIFT_CARD_EXPIRED / NO_BALANCE.'),
            '409': error_response('GIFT_CARD_BALANCE_RACE — the balance changed concurrently; retry with the same Idempotency-Key.'),
            '422': error_response('IDEMPOTENCY_KEY_REUSE.'),
        },
        'x-response-completeness': 'partial',
        'x-request-schema-source': 'zod (redeemSchema)',
        'x-rate-limit': 'Redemption traffic is additionally rate-limited (gift-card redemption limiter) to slow code guessing.',
        'x-notes': 'Atomic claim on the card row (row lock + conditional update). Failure attempts are recorded for velocity/abuse review. Fires gift_card.redeemed + gift_card.balance_changed. Face value is stored value, never cash.',
        'x-example-query': '',
    }
}

d['paths']['/api/v1/gift-cards/validate'] = {
    'post': {
        'operationId': 'giftCards_validate',
        'tags': ['Gift Cards (developer API)'],
        'summary': 'Validate a card without redeeming',
        'description': 'Checks status, expiry, currency and remaining balance and reports redemption eligibility. Never mutates state. Requires gift_cards:read.',
        'security': KEY,
        'parameters': [ENV_PARAM],
        'requestBody': {'required': True, 'content': {'application/json': {
            'schema': {'type': 'object', 'properties': {
                'card_id': {'type': 'integer', 'description': 'Card id (or use card_number).'},
                'card_number': {'type': 'string', 'description': 'Public serial (or use card_id).'},
                'amount': {'type': 'number', 'description': 'Optional planned redemption amount — checked against the balance.'},
                'currency': {'type': 'string', 'description': 'Optional expected currency — mismatches are reported.'},
            }},
            'example': {'card_id': 4125, 'amount': 3000, 'currency': 'NGN'},
        }}},
        'responses': {
            '200': envelope(
                {'type': 'object', 'properties': {
                    'valid': {'type': 'boolean'}, 'reason': {'type': 'string', 'nullable': True},
                    'code': {'type': 'string', 'example': 'OK'}, 'card_id': {'type': 'integer'},
                    'status': {'type': 'string'}, 'balance': {'type': 'number'},
                    'currency': {'type': 'string'}, 'environment': {'type': 'string'},
                    'expires_at': {'type': 'string', 'nullable': True}}},
                {'valid': True, 'reason': None, 'code': 'OK', 'card_id': 4125, 'status': 'ACTIVE', 'balance': 12000, 'currency': 'NGN', 'environment': 'SANDBOX', 'expires_at': '2027-10-23T10:15:00.000Z'},
                'Eligibility verdict. invalid responses carry reason codes: NOT_FOUND, EXPIRED, CANCELLED, NO_BALANCE, SUSPENDED, NOT_ACTIVATED, CURRENCY_MISMATCH, INSUFFICIENT_BALANCE, ENVIRONMENT_FORBIDDEN.'),
        },
        'x-response-completeness': 'partial',
        'x-request-schema-source': 'zod (validateSchema)',
        'x-rate-limit': '60 requests/minute per credential.',
        'x-notes': 'Non-mutating. Safe for pre-checkout UX.',
        'x-example-query': '',
    }
}

d['paths']['/api/v1/gift-cards/transactions'] = {
    'get': {
        'operationId': 'giftCards_transactions',
        'tags': ['Gift Cards (developer API)'],
        'summary': 'Retrieve authorized transaction history',
        'description': 'Lists redemptions for cards issued by the calling application only (never another application’s activity). Requires gift_cards:read.',
        'security': KEY,
        'parameters': [
            {'name': 'card_id', 'in': 'query', 'required': False, 'description': 'Narrow to one card (must belong to this application).', 'schema': {'type': 'integer'}},
            {'name': 'limit', 'in': 'query', 'required': False, 'description': '1–200 (default 50).', 'schema': {'type': 'integer'}},
            ENV_PARAM,
        ],
        'responses': {
            '200': envelope(
                {'type': 'array', 'items': {'type': 'object', 'properties': {
                    'type': {'const': 'REDEMPTION'},
                    'transaction_reference': {'type': 'string', 'nullable': True},
                    'redemption_id': {'type': 'integer'}, 'card_id': {'type': 'integer'},
                    'card_number': {'type': 'string', 'nullable': True},
                    'amount': {'type': 'number'}, 'balance_after': {'type': 'number'},
                    'status': {'type': 'string'}, 'created_at': {'type': 'string'}}}},
                [{'type': 'REDEMPTION', 'transaction_reference': 'WGC-R-MCLT9K2P-4F2011A3', 'redemption_id': 9011, 'card_id': 4125, 'card_number': 'WMPC-GC-9717-4425-8830', 'amount': 3000, 'balance_after': 9000, 'status': 'PARTIAL', 'created_at': '2026-10-23T11:02:00.000Z'}],
                'Transaction history scoped to the calling application.'),
            '404': error_response('Card not found or not issued by this application.'),
        },
        'x-response-completeness': 'partial',
        'x-request-schema-source': 'source-reviewed',
        'x-rate-limit': '60 requests/minute per credential.',
        'x-notes': 'Every successful financial row carries a unique transaction_reference.',
        'x-example-query': 'card_id=4125&limit=50',
    }
}

d['paths']['/api/v1/gift-cards/{id}/cancel'] = {
    'post': {
        'operationId': 'giftCards_cancel',
        'tags': ['Gift Cards (developer API)'],
        'summary': 'Cancel an eligible card',
        'description': 'Cancels (revokes) a card issued by this application when the lifecycle rules permit it (UNACTIVATED/ACTIVE/SUSPENDED → REVOKED; terminal cards cannot be cancelled). Requires gift_cards:write.',
        'security': KEY,
        'parameters': [
            {'name': 'id', 'in': 'path', 'required': True, 'description': 'Card id.', 'schema': {'type': 'integer'}},
            ENV_PARAM,
        ],
        'requestBody': {'required': False, 'content': {'application/json': {
            'schema': {'type': 'object', 'properties': {'reason': {'type': 'string', 'maxLength': 500}}},
            'example': {'reason': 'customer request — duplicate order'},
        }}},
        'responses': {
            '200': envelope(card_props(), {**CARD_EXAMPLE, 'status': 'REVOKED', 'balance': 0}, 'Card cancelled. Remaining balance is forfeited — refunds/reversals are separate, permission-gated operations.'),
            '403': error_response('GIFT_CARD_CANCEL_FORBIDDEN — only the issuing application may cancel.'),
            '409': error_response('INVALID_TRANSITION — the card is in a terminal state.'),
        },
        'x-response-completeness': 'partial',
        'x-request-schema-source': 'zod (cancelSchema)',
        'x-rate-limit': '60 requests/minute per credential.',
        'x-notes': 'Audited (gift_card_api_cancelled). Fires gift_card.cancelled when subscribed. Cancelled cards cannot be redeemed or reactivated.',
        'x-example-query': '',
    }
}

d['paths']['/api/v1/developers/me'] = {
    'get': {
        'operationId': 'developers_me',
        'tags': ['Developer API'],
        'summary': 'Authenticated developer account and API access',
        'description': 'Returns the calling credential’s developer profile: production approval state, masked API keys (prefix + scopes + environment + limits) and registered webhook endpoints. Secrets are never included. Requires developers:read.',
        'security': KEY,
        'parameters': [ENV_PARAM],
        'responses': {
            '200': envelope(
                {'type': 'object', 'properties': {
                    'user_id': {'type': 'integer'},
                    'organization_name': {'type': 'string', 'nullable': True},
                    'approved_for_production': {'type': 'boolean'},
                    'api_keys': {'type': 'array', 'items': {'type': 'object'}},
                    'webhooks': {'type': 'array', 'items': {'type': 'object'}}}},
                {'user_id': 77, 'organization_name': 'Example Integrations Ltd', 'approved_for_production': True,
                 'api_keys': [{'id': 12, 'name': 'checkout-prod', 'key_prefix': 'wmck_9f21c0ab', 'scopes': ['gift_cards:read', 'gift_cards:redeem'], 'environment': 'PRODUCTION', 'is_active': True, 'rate_limit_per_min': 60, 'quota_per_day': None, 'rotated_at': None, 'last_used_at': '2026-10-23T12:00:00.000Z', 'created_at': '2026-10-01T09:00:00.000Z'}],
                 'webhooks': [{'id': 3, 'url': 'https://integrator.example.test/hooks/wmpc', 'events': ['gift_card.redeemed', 'gift_card.balance_changed'], 'is_active': True, 'created_at': '2026-10-01T09:05:00.000Z'}]},
                'Developer access summary (keys masked to their prefix).'),
            '401': error_response('Invalid or revoked API key.'),
            '403': error_response('INSUFFICIENT_SCOPE — developers:read required.'),
        },
        'x-response-completeness': 'partial',
        'x-request-schema-source': 'source-reviewed',
        'x-rate-limit': '60 requests/minute per credential.',
        'x-notes': 'Credential management itself (create/rotate/revoke keys, register webhooks, request production access) happens in the WMPC Developer Portal at /developer with a signed-in session.',
        'x-example-query': '',
    }
}

json.dump(d, open(PATH, 'w'), indent=2, ensure_ascii=False)
print('ops now:', sum(len(v) for v in d['paths'].values()), '| tags:', [t['name'] for t in d['tags']][-2:])
