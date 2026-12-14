"""Test worker: real SDK and Ed25519, transport delegated to the local lab over pipes."""
import base64
import json
import re
import sys
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'python'))
from wmpc.installation import InstallationClient, LicensingError


def emit(**payload):
    print(json.dumps(payload), flush=True)


def send(url, headers, body, limit):
    emit(request=dict(url=url, headers=headers, body=body.decode('utf-8')))
    response = json.loads(input())
    if response is None:
        raise TimeoutError()
    return response['status'], base64.b64decode(response['body'], validate=True)[:limit + 1]


config = json.loads(input())
key = Ed25519PrivateKey.generate()
config['publicKey'] = base64.urlsafe_b64encode(key.public_key().public_bytes_raw()).decode().rstrip('=')
if re.fullmatch(r"https://127\.0\.0\.1:\d+", config['origin']):
    client = InstallationClient(config, key.sign)
elif config['origin'] == 'https://sandbox.windels.invalid':
    client = InstallationClient(config, key.sign, send)
else:
    raise ValueError()
emit(result=client.descriptor())
methods = {'activate': client.activate, 'check': client.check,
           'release': client.release, 'download': client.download_update}
for line in sys.stdin:
    method, args = json.loads(line)
    try:
        result = methods[method](*args)
        if method == 'download' and result:
            result['bytes'] = base64.b64encode(result['bytes']).decode()
        emit(result=result)
    except LicensingError:
        emit(error=True)
