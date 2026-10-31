# Terminal Registration

A POS terminal is a named checkout device bound to one branch, with its own
offline behaviour and audit trail. Terminals are data (model
`RetailPosTerminal`, table `retail_pos_terminals`), not configuration files, so
every transaction can be attributed to a specific till.

## Terminal fields

| Field | Purpose |
|-------|---------|
| `terminal_name` | Human label, e.g. "Front Till 1". Unique within the store. |
| `terminal_code` | Short machine code, unique within the store. |
| `store_id` / `branch_id` | Owning store and the branch whose stock it sells. |
| `status` | `ACTIVE`, `INACTIVE`, `RETIRED`. |
| `hardware_profile` | Optional notes (printer, scanner, drawer model). |
| `offline_credit_limit` | Max shoppable value of `OFFLINE_PENDING` sales not yet synced. |
| `is_offline_enabled` | Whether this till may queue offline sales at all. |

## Registering a terminal

Via API (vendor manager token):

```
POST /api/v1/retail/terminals
{
  "store_id": 1,
  "branch_id": 2,
  "terminal_name": "Front Till 1",
  "terminal_code": "T1",
  "is_offline_enabled": true,
  "offline_credit_limit": 250000
}
```

Or from the vendor dashboard: **Vendor → Retail → Terminals → New terminal**.

Registration validates the branch belongs to the vendor's store and that the
terminal name/code are unique within the store.

## Activating a till for a device

The POS web app remembers the active terminal in browser storage under the key
`wmpc_pos_terminal`. Opening `/pos` the first time prompts for the terminal to
use; after that the id is attached to every checkout, void, and offline sync so
server-side idempotency and per-terminal audit work.

Cashiers can switch terminals from the till menu; the switch is logged.

## Offline behaviour per terminal

- If `is_offline_enabled` is false, the till refuses offline checkout outright.
- If enabled, the sum of that till's still-unsynced `OFFLINE_PENDING` sales must
  not exceed `offline_credit_limit`; crossing it blocks further offline sales
  (this caps the cash-drawer exposure of an unconnected store).
- Each offline sale stores a `clientTxnId`; re-submitting the same id after
  reconnection returns the original transaction instead of creating a duplicate
  (see `offline-sync.md`).

## Retiring a terminal

`PATCH /api/v1/retail/terminals/:id { "status": "RETIRED" }` — retired terminals
cannot check out; historical transactions keep their terminal reference.
