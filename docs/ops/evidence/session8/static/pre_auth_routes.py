# Session 8 — static scan: routes registered BEFORE the first router-level auth guard in the same file.
# Express runs middleware in registration order; a later router.use(authenticate) does not protect earlier routes.
# Read-only. Usage (repo root): python3 docs/ops/evidence/session8/static/pre_auth_routes.py
import json, os, re, sys, collections
ROOT = '/home/user/WMPC/backend'
inv = json.load(open(os.environ.get('INV', '/tmp/pcli/s8/route-inventory.json')))
GUARD_USE = re.compile(r"\b(\w+)\.use\(\s*(authenticate|requireAuth|optionalAuth|requireRoles?\(|svc|serviceAuth|\.\.\.svc)")
VERB = re.compile(r"\b(\w+)\.(get|post|put|patch|delete|all)\(\s*['\"`]([^'\"`]*)['\"`]")
rows = []
files = sorted(set(e['file'] for e in inv['endpoints']))
for f in files:
    lines = open(os.path.join(ROOT, f), encoding='utf-8').read().split('\n')
    first_guard = None
    for i, l in enumerate(lines):
        if GUARD_USE.search(l):
            first_guard = i; break
    for i, l in enumerate(lines):
        m = VERB.search(l)
        if not m: continue
        if re.search(r"\bauthenticate\b|\brequireRoles?\(|requireAuth|\bsvc\b|requireCapability|\.\.\.svc", l):
            continue  # protected on the same line
        if first_guard is not None and i < first_guard:
            rows.append({'file': f, 'line': i + 1, 'verb': m.group(2).upper(), 'path': m.group(3), 'firstGuardLine': first_guard + 1, 'source': l.strip()[:140]})
        elif first_guard is None:
            rows.append({'file': f, 'line': i + 1, 'verb': m.group(2).upper(), 'path': m.group(3), 'firstGuardLine': None, 'source': l.strip()[:140]})
out = {'candidates': len(rows), 'filesWithCandidates': len(set(r['file'] for r in rows)),
       'noGuardInFile': sum(1 for r in rows if r['firstGuardLine'] is None),
       'guardedLaterInFile': sum(1 for r in rows if r['firstGuardLine'] is not None), 'rows': rows}
print(json.dumps(out, indent=1))
