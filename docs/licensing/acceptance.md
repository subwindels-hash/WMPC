# Independent licensing acceptance

## D7.31 · Cold-start recovery

The [previous drill](#d730--coordinated-rollback-protection) requires the independent reference process to survive. This isolated extension stores its authenticated event history in a separate directory under a different key and MAC domain. Run only in disposable local PostgreSQL:

```sh
npm --prefix backend run -s license:sandbox -- enterprise-cold
```

At successor and final confirmation, the harness kills the coordinator, witness and anchor and waits for their exit. The harness retains the keys, database processes and same-host storage. Replacements reconstruct their own histories without a supplied generation or decision. The coordinator is started in cold-verification mode, in which ordinary requests are blocked until explicit live verification checks matching histories, the authenticated owner, the fenced prior owner, target identity and the checkpoint.

The exercise repeats this with an anchor confirmation still pending. Only the exact previously prepared update can be verified; ordinary requests remain blocked until the subsequent cold verification succeeds. It also rejects the wrong anchor key, missing or partial event, incorrect head, and two independently authentic but outdated anchor histories. The existing paired rollback and witness fault tests remain part of the scenario.

After verification, the drill checks one logged PostgreSQL resume and one promotion, the 13-table checkpoint, five orders and five debits, the allocated credit, and denied billing access after revocation. Require `enterprise-cold-v1`, `reset: true`, and recovery within 60 seconds excluding the backup. Following [fresh collection](readiness.md#collect-and-review), select **Release readiness → Cold-start recovery → Download cold-start recovery evidence**.

**Boundary:** This is a test-only same-host exercise, not production recovery automation. Only the three recovery processes are stopped; the harness, ephemeral keys, supervisors, PostgreSQL and filesystem survive. The explicit gate applies to the cold-verification mode exercised here, not an independently deployed service. Authentication does not establish freshness if all histories can be rolled back together; an independently protected trusted reference is still required. Host loss, key custody across harness loss, partitions and power-failure guarantees are not established. Production remains blocked.

## D7.30 · Coordinated rollback protection

The journal and witness may agree because **both** were restored to an older point. This drill extends [durable witness recovery](#d729--durable-witness-recovery) with a separate process that remembers the latest accepted decision and at most one pending update. Run on the same isolated development host, without external endpoints, paths or credentials.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-anchor
```

The [anchor comparison](../../backend/scripts/license-enterprise-anchor.mjs) checks the authenticated journal against the disk-backed witness and then against the independent reference. The coordinator registers a proposed transition with the anchor before appending it. At the successor and final decisions, the harness interrupts the coordinator first after the journal write and again after the witness confirms but before the anchor confirms. A pending anchor cannot authorize ordinary requests. Only explicit verification of that exact transition, the live target and the stopped former owner may finish confirmation.

The [paired rollback exercise](../../backend/scripts/license-enterprise-pair.mjs) stops the coordinator and durable witness before substituting historical data from the same run. Each pair must authenticate and agree locally. The anchor must reject it before database promotion, verification or takeover can proceed.

| Restored pair | Anchor retains | Expected result |
| --- | --- | --- |
| Election, generation 1 | Successor, generation 2 | The former owner cannot regain authority. |
| Successor, generation 2 | Confirmation, generation 4 | The earlier authorization cannot trigger another promotion. |
| Intent, generation 3 | Confirmation, generation 4 | A completed decision cannot reopen as uncertain. |

The harness restores the intact pair after each probe. It also pauses the anchor listener both before and after confirming the successor and final decisions. All three request types must remain blocked while it is offline. Recovery must end with all three references at generation four and only one logged PostgreSQL resume statement.

Require exit 0, `enterprise-anchor-v1`, `reset: true` and recovery within 60 seconds excluding backup. Check the original 13-table checkpoint, five orders and debits, one allocated credit, and continued denial of revoked billing access. After [full collection](readiness.md#collect-and-review), select **Release readiness → Coordinated rollback protection → Download coordinated rollback evidence**. The JSON contains the ordered rollback and interruption cases, not the records or keys.

**Boundary:** The anchor is a separate in-memory process on the same host. Pausing its listener does not destroy its memory. The harness, temporary keys and anchor must survive. This is not protection against loss or rollback of all three references, power failure, host loss or distributed partitions. Production remains blocked.

## D7.29 · Durable witness recovery

Run this separate exercise on the same disposable Linux host as [journal rollback protection](#d728--journal-rollback-protection). It takes no external paths, connection strings or keys.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-dual
```

The [witness store](../../backend/scripts/license-enterprise-witness-store.mjs) records each preparation and confirmation in a separate numbered file. An HMAC made with a temporary key distinct from the coordinator key binds each event to its position and its predecessor. The witness syncs the event and directory, replaces the file identifying the latest event and syncs the directory again before acknowledging. A replacement must authenticate and replay every event and match the final file. It may not start a new history on a recovery request.

The [harness](../../backend/scripts/license-enterprise-dual.mjs) waits for the coordinator to exit, terminates the witness and verifies its exit before starting replacements. The new witness receives its key, not the previous in-memory state or a generation to trust.

| Both processes stopped | Required evidence after restart |
| --- | --- |
| Successor recorded, witness confirmation pending | The witness has generation one and the prepared successor. Requests stay blocked until the replacement verifies the paused target and the old database is stopped. |
| PostgreSQL writable, promotion acknowledgment lost | Generation three records a confirmed intent. The coordinator reconciles it with the writable database instead of resuming replay again. |
| Final journal entry synced, witness confirmation pending | The recovered pending tag matches only the fourth decision. Confirm it after checking the live database, then reject another promotion request. |

Five invalid witness stores must fail before opening the listener: wrong key, missing event, partial event, corrupted authentication tag and outdated head file. Three internally authentic alternatives must still fail comparison with the journal: an older generation, a different pending decision and the pre-promotion history after PostgreSQL becomes writable. Both promotion and explicit verification must refuse disagreement. The harness restores the original files between probes; this is not automatic repair.

Require exit 0, `enterprise-dual-v1`, `reset: true`, all eight witness refusals and the eight [journal refusal cases](#d728--journal-rollback-protection). The final disk state must agree with generation four. Verify one promotion, one logged resume statement, five orders and debits, one allocated credit and no restored billing access. The 60-second recovery budget includes all restarts and checks but excludes backup. After [collection](readiness.md#collect-and-review), choose **Release readiness → Durable witness recovery → Download dual recovery evidence**. The report excludes raw events, authentication tags, credentials and keys.

**Boundary:** This exercises same-host process loss with separate records on the same local filesystem. The harness retains the keys and fixed lab inventory. It does not prove recovery after host loss, simultaneous rollback of both histories, loss of key custody, power failure or distributed consensus. Production remains blocked.

## D7.28 · Journal rollback protection

An authentic journal can still be out of date. This drill adds an independent process to the [coordinator loss exercise](#d727--recovery-coordinator-loss) on the same disposable development host. It accepts no external witness, database or journal paths.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-rollback
```

The [witness](../../backend/scripts/license-enterprise-witness.mjs) holds a confirmed generation and tag in memory. It receives neither the database credentials nor the journal authentication key. Before each append the coordinator registers the proposed tag and the current parent. The [reference check](../../backend/scripts/license-enterprise-anchor.mjs) allows one pending tag at a time, in order: election, successor, promotion intent and confirmation. The witness advances only on an exact match.

| Coordinator interruption | Required recovery |
| --- | --- |
| After syncing the successor record, before witness confirmation | Block promotion. Verify the exact pending decision, stopped former owner and database, paused successor, replay position and checkpoint before confirming generation two. |
| After PostgreSQL leaves recovery, before acknowledgment | With generation three confirmed, reconcile the recorded intent against the same writable database. Do not repeat the resume statement. |
| After syncing the final record, before witness confirmation | Block ordinary requests again. Recheck the live database and confirm only the prepared fourth tag. A retry now returns a duplicate decision. |

The [fault exercise](../../backend/scripts/license-enterprise-rollback.mjs) starts replacement coordinators against eight unsafe cases: the old election record, a missing journal, a truncated record, reversed records, a different authenticated ownership history, an unavailable witness, the old intent and the earlier decision that once permitted promotion. It checks that valid older copies pass local authentication but disagree with the witness. Neither normal requests nor explicit verification may advance the reference in any of these cases. The harness restores the intact journal between probes; this is not automatic repair.

Require `enterprise-rollback-v1`, exit 0, `reset: true`, one logged resume statement and one promotion. The 60-second recovery budget includes the fault probes and final application checks. Verify five orders and debits, one allocated credit, unchanged checkpoints and no access for the revoked billing reviewer. After [full collection](readiness.md#collect-and-review), select **Release readiness → Journal rollback protection → Download journal rollback evidence**. The report lists ordered refusals and interruptions, not credentials, tags or journal data.

**Boundary:** This protects against journal rollback while the separate local witness survives. The offline probe pauses its listener without erasing its memory. Loss or rollback of both stores, power failure, distributed consensus and remote failover are outside this drill. Production remains blocked.

## D7.27 · Recovery coordinator loss

Run on the same non-root development host as [concurrent recovery](#d726--concurrent-recovery). This is a separate drill with its own coordinator process. The command takes no database, journal or fault parameters.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-coordinator
```

Two supervisors check the recovered databases and compete for the first ownership generation. The [coordinator](../../backend/scripts/license-enterprise-coordinator.mjs) records the winner in a private [journal](../../backend/scripts/license-enterprise-journal.mjs). Each record authenticates the preceding record, generation, target, decision and fixed lab inventory using a temporary HMAC key. The coordinator syncs the file and directory before proceeding.

| Last recorded decision | Required behavior |
| --- | --- |
| `elected` | Reject takeover while the first owner or its database is still running. |
| `successor` | After both stop, record the other supervisor at generation two. Kill the coordinator before it replies. Its replacement must recover this decision and refuse the old generation. |
| `intent` | Check the surviving database identity, pause position, excluded tail and financial checkpoint. Record intent **before** resuming replay. Kill the replacement after PostgreSQL leaves recovery but before confirmation. |
| `confirmed` | The next coordinator must see the same database writable and the other target still stopped. Reconcile the checkpoint, save confirmation and reject another request. |

An intent without a verified writable target never authorizes a second attempt. The exercise checks the coordinator’s logged resume statement on the winner and none on the stopped target. It also compares the 13-table checkpoint, checks five orders and debits and one allocated credit, and verifies that the revoked reviewer has no billing access. `takeoverMs` includes the first coordinator replacement and stale-request checks. The 60-second recovery budget includes both interruptions and final verification, not the initial backup.

Require exit 0, `enterprise-coordinator-v1`, two coordinator losses, one resume statement, one promotion and `reset: true`. After [full collection](readiness.md#collect-and-review), use **Release readiness → Recovery coordinator loss → Download coordinator recovery evidence**. The JSON omits credentials, journal contents and process identifiers.

**Boundary:** The [test harness](../../backend/scripts/license-enterprise-takeover.mjs) retains the temporary key and fixed lab inventory. It waits for each exit before launching the next writer. This is not concurrent coordinator consensus, protection against rollback of the entire journal to a valid prefix, power-loss testing or off-host recovery. Production remains blocked.

## D7.26 · Concurrent recovery

Run the [local encrypted recovery](#d722--encrypted-recovery) workload with two disposable PostgreSQL targets on one non-root Linux host. The command accepts no external targets, owner identifiers or election settings.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-race
```

1. After interrupting an initial restore, pause two independent clusters at the same named restore point. Both must be read-only, zero bytes from the target and free of the later marker. Each [supervisor](../../backend/scripts/license-enterprise-supervisor.mjs) checks its own database against the original checkpoint. The latest billing-seat event must be a revocation.
2. Once both are ready, release them together to create the same exclusive ownership file. Only one can win. Reject the other process’s claim and a takeover while the owner is alive.
3. Kill the elected process before promotion. Wait for its exit, verify its database is still paused, stop it and confirm the endpoint refuses connections. Only then may the other process claim epoch two. `takeoverMs` measures from the stop request through acceptance of that claim, not time to writable service.
4. The [launcher’s promotion gate](../../backend/scripts/license-enterprise-race.mjs) checks the process handle, target and epoch. Reject the old claim, wrong target and old epoch. Submit the valid claim twice concurrently and once more after promotion. Exactly one request may resume replay. Failed verification or a lost promotion response closes the gate rather than permitting another attempt.
5. Compare the promoted database with the original 13-table checkpoint. Require five orders, five debits and one allocated credit. Exercise the application’s locking permission checks on the writable winner: the revoked billing reviewer must still get no access. Compare the checkpoint again after those reads.

Require exit 0, `enterprise-race-v1`, one promotion, recovery within 60 seconds excluding backup, and `reset: true`. After [full collection](readiness.md#collect-and-review), open **Release readiness → Concurrent recovery → Download concurrency evidence**. The export contains counts, checks and timings, not connection details, keys or process identifiers.

**Boundary:** The launcher is the sole promotion authority and remains alive. This tests competing recovery requests, not concurrent new payments. The exclusive file is local to one run, not a distributed lock. Network partitions, host failure, independent storage, routing and production failover remain untested. Production remains blocked.

## D7.25 · Checkpoint crash recovery

Run this standalone exercise on the same non-root Linux development host as [key-service recovery](#d724--key-service-recovery). No checkpoint path, key or fault selector is accepted.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-crash
```

The first acknowledged custody record contains a revoked grant. A restore worker then consumes a fresh grant and is stopped after opening WAL. Before writing generation two, the [supervisor](../../backend/scripts/license-enterprise-restart.mjs) checks the observed grant digests and retains the proposed transition, its digest, the wrapping key and the confirmed parent reference in memory. The [writer](../../backend/scripts/license-enterprise-record.mjs) uses a separate candidate file, never the confirmed slot.

| Forced process termination | Observation required before retry |
| --- | --- |
| `partial` — after writing 48 bytes | The incomplete temporary file is invalid. |
| `flushed` — after syncing the file | A complete temporary file still lacks confirmation. |
| `renamed` — after publishing the candidate name | The new file is not the supervisor’s confirmed generation. |
| `synced` — after syncing the directory, before acknowledgment | A fully synced file is still unconfirmed and cannot start the service. |

The first interruption kills the live service. Subsequent write attempts use short-lived processes that reopen the confirmed record without listening for workers. After each forced exit the supervisor checks that the original digest is unchanged, tests the abandoned file against the confirmed reference, verifies that key access is offline and removes the abandoned file. Failed writes never issue another grant or submit another payment.

The final retry must acknowledge generation two and match its file digest. The old record is then stale. A replacement service must refuse the previously revoked grant **again**, refuse the spent grant and accept only the fresh retry. The audit must contain exactly two checkpoint events and 12 events in order. Database replay verifies the selected WAL position, five orders and five debits, one allocated refund, delegated permissions and exactly one promotion. The 60-second local budget includes the interrupted attempts and verification, not the initial backup.

Require exit 0, profile `enterprise-crash-v1` and `reset: true`. For the redacted JSON, run the [full collection](readiness.md#collect-and-review), refresh **Release readiness**, and select **Checkpoint crash recovery → Download crash recovery evidence**. The export lists the four interruptions separately from the service audit. It excludes grant and key values, the proposed transition and checkpoint digests.

**Boundary:** This is a same-host process-crash test with a surviving supervisor and a single coordinated writer. It does not simulate power loss, filesystem failure, concurrent supervisors, loss of the trusted reference or remote storage. Production remains blocked.

## D7.24 · Key-service recovery

Run this exercise alone on the same non-root Linux development host as [worker recovery](#d723--recovery-after-worker-loss). It uses only synthetic data. Do not provide production keys, paths or service addresses.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-custody
```

The [temporary key service](../../backend/scripts/license-enterprise-custody.mjs) now exits twice by forced termination after acknowledging completed checkpoints. The [supervisor](../../backend/scripts/license-enterprise-restart.mjs) waits for each exit, checks that recovery fails offline, then starts a different process. Only the replacement with a valid record can listen on the private socket.

| Step | Required observation |
| --- | --- |
| First checkpoint | Revoke an outstanding grant. Persist its digest, the ordered audit prefix, both temporary backup keys and their original expiration. No active grant is saved. |
| First service loss | Test missing, truncated and modified copies of the record and missing and incorrect wrapping keys. Each replacement must refuse startup before listening or publishing a restore. The original checkpoint stays intact. |
| First replacement | Reopen the checkpoint, reject the revoked grant even while a fresh grant is available, then allow the fresh worker. Interrupt that worker after WAL decryption and clean up its partial output. |
| Second service loss | Save the spent grant digest and extended history. After termination, reject the older, authentic checkpoint because it does not match the latest generation and digest. |
| Second replacement | Refuse the spent grant, allow only the fresh retry, and reconcile the ordered audit. Remove the temporary custody record before PostgreSQL replay. Check the exact WAL point, financial records and user permissions before accepting the result. |

The [record format](../../backend/scripts/license-enterprise-record.mjs) uses AES-256-GCM with a new nonce per checkpoint. The service writes a private file in a separate temporary directory, flushes it and renames it into place. The supervisor retains the wrapping key and the latest acknowledged generation and ciphertext digest in memory. Restoring the record does not extend the original key lifetime. The exercise rejects linked, non-regular and overly permissive records.

Require exit 0, `reset: true`, `enterprise-custody-v1`, two service restarts, one database promotion and this exact service history:

`seal → denied → revoked → checkpoint → online → revoked-denied → open → checkpoint → online → spent-denied → open`

An `open` records key delivery, not promotion. Offline attempts and refused record loads do not reach the socket; their outcomes appear separately. Run the [full collection](readiness.md#collect-and-review), refresh **Release readiness**, then choose **Key-service recovery → Download custody evidence**. The export includes counts, outcomes, timings and event labels, never key or grant values, their digests, or the custody file.

**Boundary:** This same-host test covers service loss after acknowledged checkpoints. It does not cover a crash during a write, loss of the supervisor or host, independently managed root keys, durable audit retention or off-site recovery. The 60-second budget is local, not an operational guarantee. Production remains blocked.

## D7.23 · Recovery after worker loss

This exercise extends [encrypted recovery](#d722--encrypted-recovery) to separate processes on the same non-root Linux development host. Run it alone from the repository root. It accepts no custom service address, grant, backup directory or database arguments.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-restart
```

The [supervisor](../../backend/scripts/license-enterprise-restart.mjs) starts a [temporary key service](../../backend/scripts/license-enterprise-custody.mjs) and a [backup worker](../../backend/scripts/license-enterprise-worker.mjs). The service keeps two temporary AES keys in memory. It delivers key material directly to the authorized worker over a private local socket, not through the launcher, command line, environment or backup directory. The supervisor keeps trusted inventory digests in memory. It must observe a successful backup worker exit before permitting recovery. The original cluster and plaintext WAL staging copy are removed before any restore worker runs.

| Exercise | Required result |
| --- | --- |
| Unauthorized request | A worker with an unissued grant receives no keys and publishes nothing. |
| Key service unavailable | Closing the socket invalidates the outstanding grant. A worker cannot open the backup while the service is offline. The old grant is still refused after the socket reopens. |
| Interrupted decryption | A newly authorized worker is forcibly stopped after verifying WAL but before opening the base. The supervisor checks the staged log digest and removes the partial directory. Neither a complete data directory nor a runnable target is published. |
| Fresh retry | A spent grant is refused even with a new grant outstanding. Another process uses the new one-use grant, authenticates both inventories and publishes them together. The service shuts down before PostgreSQL replay. |
| Database checks | Interrupted replay and retry must reach the exact named position, exclude the later marker, preserve the revoked role, reconcile the wallet and refund, and promote just once. |

Require exit 0, `reset: true`, `enterprise-restart-v1` and the ordered service audit `seal → denied → offline → online → denied → open → denied → open`. An `open` records key delivery, not successful recovery. The disconnected attempt never reaches the service. The first authorized restore worker dies; only the second completes. The local 60-second recovery budget includes source shutdown, sealing WAL, authorization checks, interrupted decryption, retry, replay and data checks.

Run the [full collection](readiness.md#collect-and-review), refresh **Release readiness**, then choose **Recovery after worker loss → Download restart evidence**. The JSON contains the event labels, aggregate counts, outcomes, timings and review metadata, not keys, grants, socket names, backup contents or tenant identifiers.

**Boundary:** The backup process exits and a restore process is killed. The key service only stops listening during the outage; its process and the supervisor survive. This does not demonstrate key persistence after service loss, isolation from the same operating-system user, off-host recovery, durable audit storage or production authorization.

## D7.22 · Encrypted recovery

Run this standalone exercise on the same non-root host as [point-in-time recovery](#d720--point-in-time-recovery). The CLI accepts no key, archive location or connection string. Do not supply real data or credentials.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-encrypted
```

The [temporary keyring](../../backend/scripts/license-enterprise-encryption.mjs) generates a 256-bit key for the stopped PostgreSQL base, makes it read-only for decryption and generates a second key for the archived write-ahead log (WAL). Each version has a ten-minute lifetime. AES-256-GCM authenticates each file using a random 12-byte nonce, a 16-byte tag and associated data binding the profile, media type, key version and relative path. The two directory fingerprints and key material remain in launcher memory.

| Exercise | Pass condition |
| --- | --- |
| Rotation | The first key cannot encrypt new data but can still recover the older base. The second key recovers the WAL. |
| Key controls | The base control file and a required WAL segment reject missing keys, the other version’s key and a simulated read at the expiration boundary. |
| Tampering | Modified ciphertext and an incorrect path fail authentication for both samples. Unit tests also cover changed tags and nonces, truncated files, missing files and failed staging cleanup. |
| Database recovery | Only after both inventories match can the launcher expose the decrypted directory to PostgreSQL. It repeats the interrupted replay, checks the named position and reconciles access and financial records. Exactly one target is promoted. |

Require exit 0, `reset: true` and `enterprise-encrypted-v1`. The 60-second recovery budget includes source shutdown, sealing the WAL, removing the original data and WAL staging copy, testing key controls, decryption, replay and verification. Base encryption is measured separately. To export checked observations, run the [full collection](readiness.md#collect-and-review), refresh **Release readiness**, then use **Encrypted enterprise recovery → Download encryption evidence**. `enterprise-encrypted.json` contains aggregate results, not key bytes, file digests, file paths or database records.

**Boundary:** This is a same-process, same-host rehearsal. PostgreSQL and its temporary WAL staging area use plaintext before sealing, and the recovery target uses plaintext after authentication. Filenames and sizes are not concealed. The launcher clears the key buffers after opening the media or on failure. It does not persist keys or provide crash recovery, secure erasure, external key management, off-site storage or production authorization.

## D7.21 · Backup integrity

Run the following standalone scenario on the non-root development host used for [point-in-time recovery](#d720--point-in-time-recovery). It creates and destroys its own PostgreSQL cluster. It never accepts an existing database, backup path or archive command.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-integrity
```

The [recovery launcher](../../backend/scripts/license-enterprise-pitr.mjs) takes two separate physical copies of the stopped cluster. PostgreSQL then archives each completed write-ahead log (WAL) segment to both directories. Before injecting faults, the launcher compares both bases with the stopped source and compares both completed archives. The [integrity checks](../../backend/scripts/license-enterprise-integrity.mjs) hash sorted relative paths, entry types, file lengths and contents with SHA-256. Links and special files are not accepted. The reference digests stay in memory outside both copies.

| Injected fault | Required observation |
| --- | --- |
| Delete the segment containing the verified restore point. | The first archive fails verification before PostgreSQL starts. |
| Flip one bit in the first backup’s control file without changing its length. | The base digest fails even when checked alongside the intact archive. Discard the damaged inputs. |
| Replay the spare to an earlier named point, before the business transactions. | PostgreSQL pauses read-only short of the intended WAL position. Refuse promotion, confirm the server is still paused, then discard that target. |
| Change the expected checkpoint digest at the correct WAL position. | The recovered table digest does not match the altered expectation. Confirm the target remains paused and discard it. |

A fresh restore from the rechecked spare must match the exact position, exclude the later marker and pass the tenant data checks **before** replay resumes. Only one promotion is allowed. The restored permissions, five debits, allocated refund and final table digest must also match. Require exit 0, `reset: true`, profile `enterprise-integrity-v1`, all four rejection flags, `spareVerified: true` and `promotions: 1`. A failure to start or a generic error is not evidence that a particular fault was detected.

The 60-second local budget includes source shutdown, media checks, rejected attempts, final recovery and verification. `interruptedMs` includes all checks and discarded attempts before the final retry; `restoreMs` includes the final pre-promotion check. Base preparation is measured separately. This tests two copies on the **same host**, not independent storage failure domains, authenticated backup provenance, concurrent media changes or a production service guarantee.

For a redacted JSON export, run the [full collection](readiness.md#collect-and-review), refresh **Release readiness**, then select **Enterprise backup integrity → Download integrity evidence**. The browser only reads the review. Failed, missing or expired evidence does not offer this download after refresh. Keep release blocked if any control fails; do not bypass a failed check to promote a target.

## D7.20 · Point-in-time recovery

Use the same non-root development host as the [cold restore](#d719--enterprise-database-restore). Run this standalone scenario from the repository root. There is no custom archive, timestamp, connection string or recovery command input.

```sh
npm --prefix backend run -s license:sandbox -- enterprise-pitr
```

The [launcher](../../backend/scripts/license-enterprise-pitr.mjs) backs up a stopped, migrated PostgreSQL cluster **before** the three synthetic tenants transact. After restart PostgreSQL archives its write-ahead log (WAL) in the private sandbox. This differs from D7.19, where the completed transactions are already in the backup.

1. Commit the purchases, operator handover and partial refund. Accept a billing seat and then revoke it. Record tenant-scoped checksums of 13 tables and create a named restore point.
2. Commit a marker **after** that point. Force a WAL segment switch and check archival of the segment containing the marker before stopping and removing the source.
3. Recover to the named point and pause read-only. Compare the replay position and data with the source checkpoint. Stop before promotion, discard the recovered directory and retry from the untouched base. The marker must be absent on both attempts and after promotion.
4. Resume only the second attempt. Reconcile five orders against five purchase debits and one allocated refund. The refunded unit must be blocked while its sibling remains usable. Verify that the successor has owner access, the former operator does not, and the billing reviewer remains denied even with the feature enabled. The steward and pending seat still consume two places.
5. Require a final matching checkpoint, exit 0 and `reset: true`. This tests database replay, not resubmission of gateway requests. A discrepancy is a failed exercise, not permission to reissue payments.

| Metric | Local interpretation |
| --- | --- |
| `gapBytes` | Must be zero at the named WAL position on both attempts. This does not imply zero loss at an arbitrary outage time. The later marker is intentionally excluded. |
| `backupMs` | Shutdown and physical base copy, before the exercise transactions. |
| `interruptedMs` | Source shutdown and removal, first replay, paused verification and discard. |
| `restoreMs` | Second copy through recovery, promotion and marker exclusion. |
| `recoveryMs` | Source shutdown through final checks, including both attempts. Must be at most `recoveryBudgetMs` (60,000 ms). Do not sum the component times with this value. |

Run the [full collection](readiness.md#collect-and-review) to update the dashboard. Under **Release readiness → Enterprise point-in-time recovery**, choose **Download replay evidence** for `enterprise-pitr.json`. The export contains aggregate observations, timestamps and the source fingerprint, not WAL, database contents or access details. Missing or stale evidence cannot enable a new export after refresh.

This is a same-host, controlled shutdown and interruption at a paused target, not a crash mid-record, an off-site backup, a production RPO/RTO or a test of external payment settlement. Release remains blocked.

## D7.19 · Enterprise database restore

This drill uses PostgreSQL rather than the [in-memory simulator](#d718--enterprise-recovery). On a non-root Linux x64 development host prepared for the [sandbox](developer-sandbox.md), with no backend dotenv files, run from the repository root:

```sh
npm --prefix backend run -s license:sandbox -- enterprise-restore
```

Use this scenario alone. It takes no backup path or database URL. It provisions a private loopback cluster through migration 197, then creates three synthetic tenants through the licensing fixtures. It stops PostgreSQL, makes a physical copy, removes the original data directory and restores to a new directory and port. The launcher disposes of the databases and queue. Require exit 0, `reset: true` and the `enterprise-cold-v1` result. A failed stage or incomplete cleanup is not a pass.

| Check | Expected observation |
| --- | --- |
| Record integrity | Tenant-scoped, read-only snapshots of 13 tables match before shutdown, after restore and after access tests. The digest includes the full ownership history, not just the six current records. |
| Operator and payer | Two accepted agreements survive. In the handover tenant the new operator has owner access and the former operator, still the payer, does not. |
| Delegation | Three of twelve places are reserved: two accepted and one pending. Delegates are denied until their local role flags are enabled. The steward cannot see price; the billing reviewer cannot see seats or installation details. |
| Wallet and partial refund | Five orders match item totals and five completed purchase debits by payer, amount and currency. One refund credit matches its allocated unit. Only that unit loses use. |
| Negative controls | On separate reads, omit the basket debit or duplicate the credit in the query input. Both must fail reconciliation. No financial rows are edited by these probes. |

`backupMs` measures shutdown and copy. `restoreMs` covers copying back and starting PostgreSQL. `recoveryMs` starts after source removal and includes restore, reconciliation and access checks. Do not add restore time twice. These are same-host observations, not total downtime, a recovery objective or proof of off-host recovery. There are no post-backup writes, external keys, package objects or live gateway integrations to recover here.

For a downloadable record, run the [full collection](readiness.md#collect-and-review), then open **Release readiness → Enterprise database restore → Download restore evidence**. The button appears only for valid, current evidence. The JSON includes counts, outcomes, timings, collection and assessment timestamps, and a source fingerprint, not tenant IDs or database contents. Running the single drill does not replace the review snapshot. The browser cannot start a restore. Production remains blocked.

## D7.18 · Enterprise recovery

**Development rehearsal only.** In the [Acceptance desk](#d717--acceptance-desk), scroll to **Enterprise recovery**. Run **Complete replay** first. The six controls should match. Then choose **Credit applied to wrong unit** and run again. Only the mixed-order control should fail, even though the total credit has not changed.

The rehearsal serializes a synthetic backup in memory. A handover, pending seat, support stop and staff allocation occur after that backup. The simulator replays the final changes twice to model a lost acknowledgement. The [checker](../../backend/scripts/license-enterprise.ts) independently compares the paused and reconstructed records against fixed expectations, not just against each other. Omitting a change or changing both snapshots the same way must not hide a discrepancy.

| Control | Expected result | Fault keys |
|---|---|---|
| Writer isolation | Old writer recorded as fenced. No physical failover is attempted. | `fence` |
| Operator succession | A verified co-owner operates a single eligible unit after one handover. The former operator does not regain operator authority. No prior private activity or outstanding reservations. | `stale` |
| Delegated seats | Two units share three reservations, including a pending status invitation. Billing review and test administration confer no spending or production installation rights. | `capacity`, `privilege` |
| Enterprise payment | The original payer, order, terms revision and one NGN wallet debit survive. No recurring organization mandate. | `payer`, `duplicate`, `mandate` |
| Personal support | A separate eligible personal mandate has one debit and a preserved STOP. No successor collection is scheduled. | `stop` |
| Mixed order | One exact ₦49 credit on a ₦118 basket applies to the explicitly selected unit B. Unit A remains usable and the ₦20 unrelated line is unchanged. | `allocation`, `residual` |

These are **separate cohorts**. Multiple seats do not qualify a unit for succession. The monthly support pilot is personal-only. A partial order credit is not permission to prorate an individual license, infer a returned unit or issue another refund. See the [rollout restrictions](deployment.md).

**Download fixture** saves only generated synthetic values. **Check a saved fixture** accepts one `enterprise-rehearsal-v1` JSON file up to 32 KiB locally. Do not import customer data. Changing the scenario or clearing the selection discards the previous comparison. Reviewer Markdown and JSON include the scenario and failed controls separately from staging; imported fields are never copied. An imported fixture is not signed or independently sourced. Even a match leaves release blocked.

### Repeat from a terminal

From the repository root with backend development dependencies installed:

```sh
npm --prefix backend run -s license:enterprise
npm --prefix backend run -s license:enterprise -- sample clean > /tmp/enterprise-clean.json
npm --prefix backend run -s license:enterprise -- check /tmp/enterprise-clean.json
npm --prefix backend run -s license:enterprise -- sample allocation > /tmp/enterprise-fault.json
npm --prefix backend run -s license:enterprise -- check /tmp/enterprise-fault.json
```

With no arguments, the matrix passes only when the clean run matches and all ten injected faults are detected. Individual `check` runs return 0 for a match, 1 for a discrepancy or schema rejection, and 2 for invocation, JSON parsing or file errors. The final example should return 1 with `basket`. No command contacts a provider, opens a database, edits live rights or authorizes a release.

### Independent database coverage

In a separate local PostgreSQL and test-queue run, **12 selected cases passed** in `backend/tests/licenseActivation.test.ts` (61 not selected). These exercised actual application handlers for organization checkout, operator succession, limited delegation, competing invitations, wallet debits, dispute review, cancellation and allocation. In the new mixed basket case, two staff requests tried to allocate one credit to different units. One succeeded and one conflicted. An identical retry returned the original result, only one refund effect existed, and the unrelated order item and original debit remained unchanged. The product report correctly left the mixed order unallocated rather than assigning the entire order value to the software.

This verifies local transaction behavior, **not** an enterprise database backup restore. The synthetic replay is not a substitute for independently captured staging observations or the existing pinned personal rollback bundle. The D7.18 development reference changes only the build group (new npm command) and check group (dashboard, simulator and tests), not the approved feature ceilings.

## D7.17 · Acceptance desk

Open **Acceptance desk** at `/#acceptance` in the [local dashboard](developer-sandbox.md#dashboard-quick-start). Use a trusted checkout in a secure browser context. No application registration, test purchase or database session is required. Finish a guided or shared registry session first.

1. **Candidate drift** compares seven groups on the dashboard host. Choose **Compare again** after changes. The read-only request returns group names, differences and a check time, not source files or expected hashes. An unavailable comparison is not a match. Matching the reference does not resolve the freeze variance.
2. **Staging evidence** uses the [offline checks](deployment.md#staging-evidence-review-offline). Enter the expected staging domain, release SHA, channel and independently obtained [evidence digest](#bundle-custody). Select exactly the eight required JSON files plus the gateway report when applicable, each at most 1 MiB. Check the rollback cohort, charge and reversal amounts, holder continuity, access and checkpoint order. A schema error can prevent comparison. Agreement on the sample does not override other blockers. The browser uses its own clock and cannot check the live database.
3. **SDK integrity** uses the [portal verifier](../../sdk/release/README.md#inspect-a-bundle-in-the-developer-portal). Select all eight extracted files and enter the separate manifest digest. The browser checks recorded coverage and file digests, not the contents of the NuGet assembly or the installed runtime. Even a native manifest needs independent CLI verification.
4. **Reviewer report** exports the current observations as Markdown or JSON. Missing file checks are marked not checked or null. The export excludes supplied pins, target details, identities, amounts, filenames and raw records. It is always blocked for release. Retain the reviewed revision and evidence custody record separately.

Selected files are read in the tab only, never posted or written to browser storage by the desk. Editing an input invalidates the corresponding result. Clear each form or leave the page to discard it; previously downloaded reports remain on disk. The dashboard still performs its usual workspace status check and a separate read-only drift request.

The D7.17 candidate reference changes only **builds** and **checks**: esbuild, already locked at 0.28.1, is now an explicit dashboard development dependency. The shared validator, client, tooling and browser regression changed; the counted scope, direct application imports, backend domain inputs, marketplace clients and SDK groups did not. This is a development comparison point, not owner sign-off.

## D7.16 · Local acceptance evidence

**13 December 2026 — local checks complete; release blocked.** These checks answer three different questions: whether the reviewed code changed, whether a restored sample agrees with finance and identity, and whether an SDK candidate contains a native .NET package. None grants permission to stage, publish, change the freeze or enroll a product.

## Results and open evidence

| Check | Local result | What the reviewer still needs |
|---|---|---|
| Scope and dependency drift | Seven groups matched the D7.16 working-tree reference. Equal-count method substitution and changed import tests passed. | Review the exact commit and the proposed reference independently. Six [scope decisions](owner-review.md) remain pending. |
| Financial and ownership scenarios | Six selected PostgreSQL tests passed. The local queue and database were shut down afterward. | Independent provider and financial records, a restored staging cohort and approved recovery targets. |
| Offline staging review | 42 evidence tests passed, including rejected changes to amounts, currency, holder, epoch and access. All fixtures were synthetic. | Actual staged measurements, independent capture and trusted bundle digest. No hosted run was performed. |
| SDK packages | Eight Python tests passed. The pinned `4.7.0-rc.1` rehearsal verified as a rehearsal and failed the native requirement as intended. | Hosted native build, installed package tests, independent artifact verification and provenance. No NuGet release or publication. |

The nine-file backend selection passed 105 tests **including** the 42 evidence tests. The six database tests were separate; 66 other cases in that file were not selected. Database coverage included one refund effect per unit, matching settlement and seller debit, transfer without changing the original payer, organization operator succession, issue-epoch authority and concurrent monthly collection with subsequent refund. This is not an off-host restore or provider certification.

## 1. Detect changes before review

From the repository root on Linux with Node 22 and locked dependencies:

```sh
npm --prefix backend run -s license:owner-review
npm --prefix backend run -s license:drift
npm run -s freeze:check
```

The [checker](../../backend/scripts/license-review/drift.mjs) compares the current [inventory](../../backend/scripts/license-review/owners.mjs) with a [candidate reference](../../backend/scripts/license-review/scope.json). It covers wave assignments, operations, migration metadata, direct imports and setting names, backend/frontend manifests and locks, selected backend and UI files, SDK inputs, tests and tools. File fingerprints include paths and exact bytes. This is **not** the entire repository, a recursive dependency audit or a trusted signature.

Exit 0 means the reference matches and the variance is accounted for. Exit 1 lists changed groups or unmatched freeze metrics. Exit 2 means the comparison was unavailable, for example because the router no longer matches OpenAPI. The separate freeze command still fails on the existing unapproved variance. Both checks matter.

For intentional changes, run `npm --prefix backend run -s license:drift -- --candidate` to print proposed digests without updating anything. Compare to the previous reference, review the actual diff and affected dependencies, rerun the relevant tests and record the review before replacing the reference. CI checks the reference; it does not refresh it. Never accept an unexplained change just to make CI pass.

## 2. Collect rollback evidence independently

**Only for a separately authorized trial.** Follow the [staging procedure](deployment.md#staging-evidence-review-offline). The run summary's `restore: true` alone is no longer sufficient. The companion `licensing-rollback.json` must match the [rollback schema](../../backend/scripts/license-rollback.ts) and the SHA-256 of the exact `licensing-run.json` bytes. Both offline and combined readiness checks require this evidence.

1. **Trial coordinator:** select 2–500 synthetic, personal base units of the same tenant and product. Use fresh random 32-character lowercase hexadecimal aliases for units and principals, consistent only within this run. Keep the mapping separately restricted. Select at least one paid usable unit and one fully reversed unit. Do not trigger a transfer merely to complete the check.
2. **Finance:** independently capture the original payer, currency, allocated integer minor units and applied debit/refund counts from reconciled settlement records. Count effects, not retry attempts. Exactly one debit is required per allocation. No partial refunds or offsetting discrepancies.
3. **Identity:** independently capture the single current holder and epoch for every unit. Epoch 1 has the original payer as holder; epoch 2 has a different holder and the original payer remains unchanged. Do not derive expected ownership from the restored rows.
4. **Operations:** fence the old writer, pause new charges, drain accepted settlements, capture `paused`, restore in isolation and then capture `restored`. Use ordered UTC times inside the application run. For both samples check access as well as rows: exactly one current holder, no former access, usable paid unit and no resumed use on the reversed unit. Keep the restore isolated.
5. **Independent reviewer:** compare the finance and identity source records to both observations. Reject missing, duplicate or extra units, wrong currency, inconsistent state, a cohort larger than the tenant snapshot, or changes hidden by equal aggregate totals. Preserve restricted originals. Never put customer identifiers, license material or provider references in the summary.

This narrow cohort is a continuity control, not full settlement coverage. Changes, partial adjustments, expired rights, enterprise operation and mandate histories require separate case evidence. Do not coerce them into this profile. No automatic repair, payment retry or grant is performed.

### Bundle custody

The trusted capture job computes one SHA-256 over the required files **before handoff**. Sort the required filenames in ASCII order. For each, concatenate its lowercase SHA-256, two ASCII spaces, the basename including `.json` and one LF. Hash the resulting UTF-8 bytes, including the final LF. Include the selected gateway only when applicable. For example, for an authorized Paystack capture in its restricted directory, with GNU utilities and shell `pipefail` enabled:

```sh
sha256sum config.json email.json health.json licensing-rollback.json licensing-run.json paystack.json schema.json staging-deployment-evidence.json storage.json | sha256sum
```

Transfer the first field of the final line through a separate trusted review channel as `LICENSE_EVIDENCE_SHA256`. Do not derive this input from the received directory or copy the reviewer's `bundleSha256` output into it. A missing or different value blocks with `evidence_pin`. A digest checks bytes, not the author's authority or the accuracy of the observations. Verify workflow provenance, images, approvals and the scope separately.

## 3. Verify native package readiness

Use the [candidate build instructions](../../sdk/release/README.md#verify-before-installing). The normal build and CI require `verify --require-native`. This rejects source rehearsals even with the right manifest pin. It checks for a single matching NuGet specification, the expected version and a nonempty .NET 8 assembly entry. Metadata alone cannot prove that assembly works. Require the installed consumer suite and independent build evidence before accepting a native candidate.

**Stop here if any evidence is missing.** The [release owner matrix](owner-review.md#decision-register) still governs authorization. A passing local comparison does not change the dashboard's blocked decision.
