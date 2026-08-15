"""WMPC SDK runtime — hand-written (only wmpc/operations.py is generated).

Zero-dependency Python client using only the standard library.
"""

from __future__ import annotations

import json
from typing import Any, Dict, Optional
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen


class WmpcApiError(Exception):
    """Raised for non-2xx responses (and network failures with status 0)."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code


class WmpcClient:
    def __init__(
        self,
        base_url: str = "http://localhost:5000",
        token: Optional[str] = None,
        tenant_id: Optional[str] = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.token = token
        self.tenant_id = tenant_id

    def set_token(self, token: Optional[str]) -> None:
        self.token = token

    def set_tenant_id(self, tenant_id: Optional[str]) -> None:
        self.tenant_id = tenant_id

    def request(
        self,
        method: str,
        path: str,
        path_params: Optional[Dict[str, Any]] = None,
        query: Optional[Dict[str, Any]] = None,
        body: Any = None,
    ) -> Any:
        p = path
        for key, value in (path_params or {}).items():
            p = p.replace("{%s}" % key, quote(str(value), safe=""))
        q = urlencode({k: v for k, v in (query or {}).items() if v is not None})
        url = "%s%s%s" % (self.base_url, p, ("?" + q) if q else "")

        headers = {"Accept": "application/json"}
        if self.token:
            headers["Authorization"] = "Bearer %s" % self.token
        if self.tenant_id:
            headers["X-Tenant-ID"] = str(self.tenant_id)
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")

        req = Request(url, data=data, headers=headers, method=method)
        try:
            with urlopen(req, timeout=60) as resp:
                raw = resp.read().decode("utf-8")
        except HTTPError as exc:
            raw = exc.read().decode("utf-8", errors="replace")
            try:
                payload = json.loads(raw)
            except Exception:
                payload = {}
            raise WmpcApiError(
                exc.code,
                str(payload.get("code", "HTTP_ERROR")),
                str(payload.get("message", raw or str(exc))),
            ) from exc

        if not raw:
            return None
        try:
            return json.loads(raw)
        except Exception:
            return raw
