import base64
import json
import time
import unittest
from datetime import datetime, timedelta, timezone

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from wmpc.installation import InstallationClient

TENANT = 41
PRODUCT = 92
INSTALLATION = 'e1d4d327-5f43-4a0d-b032-9485f869c3aa'
ACTIVATION = 'd55b47d6-3636-465a-a4a7-3acfa49f8dc6'
LICENSE = '7ce5c00b-fdbf-4b5c-b384-df566bb0f091'


def raw_key(key):
    raw = key.public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    return base64.urlsafe_b64encode(raw).decode().rstrip('=')


def lease(private, *, activation=ACTIVATION, hours=1):
    now = datetime.now(timezone.utc)
    payload = {
        'version': 1, 'tenantId': TENANT, 'productId': PRODUCT,
        'licenseId': LICENSE, 'activationId': activation,
        'issuedAt': now.isoformat().replace('+00:00', 'Z'),
        'expiresAt': (now + timedelta(hours=hours)).isoformat().replace('+00:00', 'Z'),
        'decision': {'use': 'allow', 'support': True, 'updates': False},
    }
    manifest = json.dumps(payload, separators=(',', ':'))
    signature = base64.b64encode(private.sign(manifest.encode())).decode()
    return {'manifest': manifest, 'signature': signature, 'expiresAt': payload['expiresAt']}


class OfflineLeaseTests(unittest.TestCase):
    def setUp(self):
        self.private = Ed25519PrivateKey.generate()
        self.pin = raw_key(self.private.public_key())
        self.cached = lease(self.private)
        self.store = {'publicKey': self.pin, 'load': lambda: self.cached,
                      'save': lambda value: setattr(self, 'cached', value)}
        config = {'origin': 'https://licenses.example', 'tenantId': TENANT, 'productId': PRODUCT,
                  'installationId': INSTALLATION, 'publicKey': self.pin, 'environment': 'PRODUCTION',
                  'offlineLease': self.store}
        self.client = InstallationClient(config, lambda _message: b'x' * 64,
                                         lambda *_args: (_ for _ in ()).throw(OSError('offline')))

    def test_matching_signed_lease_is_used_on_network_failure(self):
        self.assertEqual(self.client.check({'activationId': ACTIVATION, 'licenseId': LICENSE}, '1.0.0'),
                         {'use': 'allow', 'support': True, 'updates': False})

    def test_mismatch_expiry_and_overlong_lease_fail_closed(self):
        binding = {'activationId': ACTIVATION, 'licenseId': LICENSE}
        self.cached = lease(self.private, activation=INSTALLATION)
        self.assertEqual(self.client.check(binding, '1.0.0')['use'], 'unavailable')
        self.cached = lease(self.private, hours=25)
        self.assertEqual(self.client.check(binding, '1.0.0')['use'], 'unavailable')
        self.cached = None
        self.assertEqual(self.client.check(binding, '1.0.0')['use'], 'unavailable')

    def test_explicit_http_rejection_clears_cache_and_denies(self):
        self.client._send = lambda *_args: (401, b'')
        result = self.client.check({'activationId': ACTIVATION, 'licenseId': LICENSE}, '1.0.0')
        self.assertEqual(result, {'use': 'deny', 'support': False, 'updates': False})
        self.assertIsNone(self.cached)


if __name__ == '__main__':
    unittest.main()
