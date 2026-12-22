"""Online v1 licensing. The host owns the installation signer and release pin."""

import base64
import hashlib
import http.client
import json
import re
import time
import uuid
from datetime import datetime
from urllib.parse import urlsplit

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey


class LicensingError(Exception):
    def __init__(self):
        super().__init__("Licensing operation unavailable")


class _HttpRejected(Exception):
    def __init__(self, status):
        self.status = status


def _require(ok):
    if not ok:
        raise LicensingError()


def _uuid(value):
    _require(isinstance(value, str) and str(uuid.UUID(value)) == value)
    return value


def _version(text):
    _require(re.fullmatch(r"(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8})){2}", text))
    return tuple(map(int, text.split(".")))


def _key(text):
    _require(re.fullmatch("[a-zA-Z0-9_-]{43}", text))
    raw = base64.urlsafe_b64decode(text + "=")
    _require(base64.urlsafe_b64encode(raw).decode() == text + "=")
    return Ed25519PublicKey.from_public_bytes(raw)


def _b64(raw):
    return base64.b64encode(raw).decode("ascii")


def _send(url, headers, body, limit):
    target = urlsplit(url)
    conn = http.client.HTTPSConnection(target.hostname, target.port, timeout=10)
    try:
        conn.request("POST", target.path, body, headers)
        response = conn.getresponse()
        return response.status, response.read(limit + 1)
    finally:
        conn.close()


class InstallationClient:
    def __init__(self, config, sign, send=_send):
        try:
            c = dict(config)
            _require(re.fullmatch(r"https://[a-z0-9.-]+(?::[0-9]+)?", c["origin"]))
            _require(all(type(c[k]) is int and c[k] > 0 for k in ("tenantId", "productId")))
            _uuid(c["installationId"])
            _key(c["publicKey"])
            _require(c["environment"] in ("PRODUCTION", "STAGING", "DEVELOPMENT", "LOCALHOST"))
            _require("host" not in c or re.fullmatch("[a-z0-9.-]{1,253}", c["host"]))
            offline = c.get("offlineLease")
            if offline is not None:
                _require(isinstance(offline, dict) and callable(offline.get("load")) and callable(offline.get("save")))
                _key(offline.get("publicKey"))
            self._config, self._sign, self._send = c, sign, send
        except Exception:
            raise LicensingError() from None

    def descriptor(self):
        fields = ("productId", "installationId", "publicKey", "environment", "host")
        return {k: self._config[k] for k in fields if k in self._config}

    def _post(self, path, key_id, payload, token=None, size=None):
        token = str(uuid.uuid4()) if token is None else _uuid(token)
        tenant = str(self._config["tenantId"])
        url = self._config["origin"] + "/api/v1/licensing" + path
        body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode()
        digest = "sha-256=:" + _b64(hashlib.sha256(body).digest()) + ":"
        now = int(time.time())
        params = (
            '("@method" "@target-uri" "content-digest" "x-tenant-id" "idempotency-key")'
            f';created={now};expires={now+60};nonce="{uuid.uuid4()}";keyid="{_uuid(key_id)}";alg="ed25519"'
        )
        message = "\n".join(
            [
                '"@method": POST',
                f'"@target-uri": {url}',
                f'"content-digest": {digest}',
                f'"x-tenant-id": {tenant}',
                f'"idempotency-key": {token}',
                f'"@signature-params": {params}',
            ]
        )
        signature = self._sign(message.encode())
        _require(len(signature) == 64)
        headers = {
            "Content-Type": "application/json",
            "X-Tenant-ID": tenant,
            "Idempotency-Key": token,
            "Content-Digest": digest,
            "Signature-Input": "sig1=" + params,
            "Signature": "sig1=:" + _b64(signature) + ":",
        }
        status, raw = self._send(url, headers, body, size or 131072)
        if status != (201 if path == "/activations" else 200):
            raise _HttpRejected(status)
        if size is not None:
            _require(len(raw) == size)
            return raw
        _require(len(raw) <= 131072)
        response = json.loads(raw.decode())
        _require(response["success"] is True and isinstance(response["data"], dict))
        return response["data"]

    def activate(self, pairing, request_id):
        try:
            c = self._config
            _require(
                all(
                    pairing[k] == c[k] and type(pairing[k]) is type(c[k])
                    for k in ("tenantId", "productId", "installationId")
                )
            )
            _require(pairing["canonicalTarget"] == c.get("host", "device:" + c["installationId"]))
            _require(re.fullmatch("[a-f0-9]{64}", pairing["challenge"]))
            payload = {k: pairing[k] for k in ("pairingId", "installationId", "productId", "challenge")}
            if "replacement" in pairing:
                link = pairing["replacement"]
                _require(isinstance(link, dict) and set(link) == {"activationId", "environment"})
                _require(link["environment"] == c["environment"])
                _uuid(link["activationId"])
                payload["replacement"] = link
            data = self._post("/activations", pairing["pairingId"], payload, _uuid(request_id))
            decision = data["decision"]
            _require(type(decision["productId"]) is int and decision["productId"] == c["productId"])
            return {
                "activationId": _uuid(data["activationId"]),
                "licenseId": _uuid(decision["licenseId"]),
            }
        except Exception:
            raise LicensingError() from None

    def _offline_decision(self, binding):
        store = self._config.get("offlineLease")
        if store is None:
            return None
        try:
            cached = store["load"]()
            _require(isinstance(cached, dict) and isinstance(cached.get("manifest"), str))
            _require(isinstance(cached.get("signature"), str) and isinstance(cached.get("expiresAt"), str))
            signature = base64.b64decode(cached["signature"], validate=True)
            _require(base64.b64encode(signature).decode("ascii") == cached["signature"])
            _key(store["publicKey"]).verify(signature, cached["manifest"].encode())
            payload = json.loads(cached["manifest"])
            decision = payload["decision"]
            issued = datetime.fromisoformat(payload["issuedAt"].replace("Z", "+00:00")).timestamp()
            expires = datetime.fromisoformat(payload["expiresAt"].replace("Z", "+00:00")).timestamp()
            now = time.time()
            _require(payload["version"] == 1 and payload["tenantId"] == self._config["tenantId"]
                and payload["productId"] == self._config["productId"]
                and payload["activationId"] == binding["activationId"]
                and payload["licenseId"] == binding["licenseId"] and decision["use"] == "allow"
                and type(decision["support"]) is bool and type(decision["updates"]) is bool
                and issued <= now + 300 and issued < expires <= issued + 86400 and now < expires
                and cached["expiresAt"] == payload["expiresAt"])
            return {"use": "allow", "support": decision["support"], "updates": decision["updates"]}
        except Exception:
            return None

    def check(self, binding, installed_version):
        server_responded = False
        try:
            aid = binding["activationId"]
            product = self._config["productId"]
            _require(isinstance(installed_version, str) and 0 < len(installed_version) <= 80)
            data = self._post(
                "/installations/check",
                aid,
                {"activationId": aid, "productId": product, "installedVersion": installed_version},
            )
            server_responded = True
            _require(
                type(data["productId"]) is int
                and data["productId"] == product
                and data["licenseId"] == _uuid(binding["licenseId"])
            )
            support, updates = data["support"]["allowed"], data["updates"]["allowed"]
            valid, allowed = data["activation"]["bindingValid"], data["use"]["allowed"]
            _require(type(support) is bool and type(updates) is bool)
            _require(type(valid) is bool and type(allowed) is bool)
            denied = valid is False or allowed is False
            _require(denied or (valid is True and allowed is True and data["status"] == "ACTIVE"))
            store = self._config.get("offlineLease")
            if store is not None:
                lease = data.get("offlineLease")
                if not denied and lease is not None:
                    _require(isinstance(lease, dict) and isinstance(lease.get("manifest"), str)
                        and isinstance(lease.get("signature"), str) and isinstance(lease.get("expiresAt"), str))
                    store["save"](lease)
                else:
                    try:
                        store["save"](None)
                    except Exception:
                        pass
            return {"use": "deny" if denied else "allow", "support": support, "updates": updates}
        except _HttpRejected as error:
            if 400 <= error.status < 500 and error.status != 429:
                store = self._config.get("offlineLease")
                if store is not None:
                    try:
                        store["save"](None)
                    except Exception:
                        pass
                return {"use": "deny", "support": False, "updates": False}
        except Exception:
            if server_responded:
                return {"use": "unavailable"}
        offline = self._offline_decision(binding)
        return offline if offline is not None else {"use": "unavailable"}

    def release(self, binding, reason, request_id):
        try:
            aid = _uuid(binding["activationId"])
            _require(3 <= len(reason.strip()) <= 500)
            data = self._post(
                f"/activations/{aid}/deactivate", aid, {"reason": reason}, _uuid(request_id)
            )
            datetime.fromisoformat(data["closedAt"].replace("Z", "+00:00"))
        except Exception:
            raise LicensingError() from None

    def download_update(self, binding, installed_version, pinned_key, channel="stable"):
        try:
            c = self._config
            key = _key(pinned_key)
            installed = _version(installed_version)
            _require(channel in ("stable", "beta"))
            aid, license_id = binding["activationId"], _uuid(binding["licenseId"])
            data = self._post(
                "/updates/check",
                aid,
                {
                    "productId": c["productId"],
                    "activationId": aid,
                    "installedVersion": installed_version,
                    "channel": channel,
                },
            )
            flags = [data[k] for k in ("available", "compatible", "eligible")]
            _require(
                all(type(f) is bool for f in flags) and data["updates"]["allowed"] is data["eligible"]
            )
            if not all(flags):
                return None
            sig = base64.b64decode(data["signature"], validate=True)
            _require(_b64(sig) == data["signature"])
            key.verify(sig, data["manifest"].encode())
            m, latest = json.loads(data["manifest"]), data["latest"]
            _require(m["keyId"] == "windels-v1" and m["channel"] == channel)
            _require(all(type(m[k]) is int and m[k] == c[k] for k in ("productId", "tenantId")))
            _require(
                _version(m["version"]) > installed
                and (m["minimumVersion"] is None or _version(m["minimumVersion"]) <= installed)
            )
            _require(
                type(m["size"]) is int
                and 0 < m["size"] <= 16777216
                and re.fullmatch("[a-f0-9]{64}", m["sha256"])
            )
            _require(type(m["sequence"]) is int and m["sequence"] > 0 and latest["withdrawn"] is False)
            _require(
                all(
                    m[k] == latest[k] and type(m[k]) is type(latest[k])
                    for k in ("sequence", "versionId", "channel", "version", "minimumVersion")
                )
            )
            grant = self._post(
                "/downloads",
                aid,
                {"licenseId": license_id, "activationId": aid, "versionId": _uuid(m["versionId"])},
            )
            _require(
                all(grant[k] == m[k] for k in ("size", "version", "sha256"))
                and type(grant["size"]) is int
            )
            _require(re.fullmatch("[a-f0-9]{64}", grant["grant"]))
            raw = self._post(
                "/downloads/consume",
                aid,
                {"activationId": aid, "grant": grant["grant"]},
                size=m["size"],
            )
            _require(hashlib.sha256(raw).hexdigest() == m["sha256"])
            return {"version": m["version"], "bytes": raw}
        except Exception:
            raise LicensingError() from None
