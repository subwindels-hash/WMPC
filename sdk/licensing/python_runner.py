"""Protocol runner. No outbound HTTP."""

import base64
import json
import sys
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
from wmpc.installation import InstallationClient, LicensingError
from examples.installation import connect

suite = json.load(sys.stdin)
key = Ed25519PrivateKey.generate()
public = base64.urlsafe_b64encode(key.public_key().public_bytes_raw()).decode().rstrip("=")
config = dict(suite["config"], publicKey=public)
transcript = []


def send(url, headers, body, limit):
    transcript.append([url, headers, body.decode()])
    response = replies.pop(0)
    if not response:
        raise TimeoutError("synthetic private detail")
    return response[0], response[1].encode()[: limit + 1]


assert connect(config, key.sign).descriptor()["publicKey"] == public
client = InstallationClient(config, key.sign, send)
methods = {
    "activate": client.activate,
    "check": client.check,
    "release": client.release,
    "downloadUpdate": client.download_update,
}
for case in suite["cases"]:
    replies = case["replies"]
    try:
        result = methods[case["method"]](*case["args"])
        if result and "bytes" in result:
            result["bytes"] = result["bytes"].decode()
    except LicensingError as exc:
        assert str(exc) == "Licensing operation unavailable"
        result = "error"
    if result != case["expected"] or replies:
        raise AssertionError(case["name"])
json.dump(dict(publicKey=public, transcript=transcript), sys.stdout)
