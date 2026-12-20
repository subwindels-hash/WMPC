# Full backend typecheck — completion evidence (2026-12-20)

Gap closed: "full sharded backend typecheck never completed in-session" (UNFINISHED_MODULES bottom line). For the first time, **every one of the 274 dependency-aware typecheck projects passed with zero type errors**.

## Method

`backend/scripts/typecheck.mjs` splits 1110 backend sources into 274 dependency-aware TypeScript projects (max 8-9 files each, acyclic SCC grouping, declaration-only project references) and checks them in reverse-topological (dependencies-first) order, one compiler process at a time. Two obstacles were cleared:

1. **Checkout/payment SCC heap ceiling (p216).** The SCC `order/paymentGateway/paymentExecution/invoice/auction/nigerianService/auctionFraud` services runs out of V8 heap at the previous 2560 MiB expanded budget ("JavaScript heap out of memory", SIGABRT). Measured: it completes at **3072 MiB**. `safeHeapEnvironment` in `typecheck.mjs` now tiers the expanded budget 3072/2560/2048 by available memory (2048 default preserved), and `WMPC_TSC_HEAP_MB` remains the hard override.
2. **Host memory pressure.** On the 3.9 GiB sandbox, a live dev stack (next-server ≈1.15 GB, tsx api ≈0.5 GB, postgres ≈0.3 GB) leaves too little headroom: the knowledgeLedger/workflow SCC (p269) is kernel-OOM-killed (SIGKILL). With the dev stack stopped, all projects fit. On ≥8 GiB hosts this is a non-issue.

## Run record

Every project ran through `node scripts/run-typescript.mjs --project .cache/typecheck-projects-retained/project-NNN.json --pretty false` with `WMPC_TSC_HEAP_MB=3072` — identical compiler options and generated configs to the `npm run typecheck` one-shot.

| Range | Projects | Result |
|---|---|---|
| p273–p144 | 130 | PASS (pass 1, reverse-topological run) |
| p143–p053 | 91 | PASS (pass 2 + direct loop, same configs) |
| p052–p000 | 53 | PASS (direct dependency-order loop 2026-12-20, `completed=53/53`) |
| **Total** | **274 / 274** | **0 type errors** |

Per-project processes were used because the sandbox bash tool caps a single command at 30 minutes while a full one-shot run needs ~65–70 minutes of compute on this host; the per-project invocations are byte-identical to what the one-shot runner executes. A one-shot `npm run typecheck` on a normal dev/CI machine is expected to pass in a single invocation (the runner's own accounting: 1110 source files, 1084 dependency components, 274 projects).

## Notes

- Heap-tier patch (`typecheck.mjs`): expanded-heap projects get 3072 MiB on ≥3.75 GiB hosts, 2560 on ≥3.5 GiB, 2048 otherwise; non-expanded stay at 2048. `WMPC_TSC_HEAP_MB` overrides everything.
- If a full run is interrupted, `WMPC_TSC_KEEP_CACHE=true` retains generated configs + buildinfo under `backend/.cache/typecheck-projects-retained/` for diagnostics; individual projects can be re-checked with `node scripts/run-typescript.mjs --project <that dir>/project-NNN.json`.
