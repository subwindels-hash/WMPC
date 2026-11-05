# Session 8 — static reachability: which pre-auth route files can reach platform-context code within 3 import hops.
# Over-approximation (import != call). Each hit must be verified by reading the handler. Read-only.
import json, os, re, collections
SRC = '/home/user/WMPC/backend/src'
cand = json.load(open('/home/user/WMPC/docs/ops/evidence/session8/static/pre_auth_candidates.json'))['rows']
IMPORT = re.compile(r"(?:import|export)\s[^'\"]*?from\s+['\"](\.[^'\"]+)['\"]|import\(\s*['\"](\.[^'\"]+)['\"]\s*\)|require\(\s*['\"](\.[^'\"]+)['\"]\s*\)")
MARKERS = {
 'SUPER_ADMIN literal': re.compile(r"'SUPER_ADMIN'"),
 'platform context helper': re.compile(r"\b\w*PlatformContext\s*\("),
 'tenantId===null escalation': re.compile(r"tenantId\s*===\s*null\s*\?\s*'SUPER_ADMIN'"),
}
def resolve(base, rel):
    if rel.endswith('.js'): rel = rel[:-3]
    p = os.path.normpath(os.path.join(os.path.dirname(base), rel))
    for cand_p in [p + '.ts', p + '.tsx', os.path.join(p, 'index.ts'), p + '.js']:
        if os.path.isfile(cand_p): return cand_p
    return None
cache = {}
def info(path):
    if path in cache: return cache[path]
    t = open(path, encoding='utf-8', errors='replace').read()
    marks = sorted(k for k, rx in MARKERS.items() if rx.search(t))
    imps = []
    for m in IMPORT.finditer(t):
        rel = next(g for g in m.groups() if g)
        r = resolve(path, rel)
        if r: imps.append(r)
    cache[path] = (marks, imps)
    return cache[path]
def reach(start, depth=3):
    seen = {start: 0}; frontier = [start]; hits = set()
    for d in range(depth + 1):
        nxt = []
        for p in frontier:
            marks, imps = info(p)
            hits.update(marks)
            if d < depth:
                for i in imps:
                    if i not in seen:
                        seen[i] = d + 1; nxt.append(i)
        frontier = nxt
    return sorted(hits), len(seen)
results = {}
for r in cand:
    fp = os.path.join('/home/user/WMPC/backend', r['file'])
    key = r['file']
    if key not in results:
        marks, n = reach(fp)
        results[key] = {'markers': marks, 'reachableFiles': n}
hit_files = {f: v for f, v in results.items() if v['markers']}
rows = [dict(r, **{'markers': results[r['file']]['markers']}) for r in cand if results[r['file']]['markers']]
out = {'candidateFiles': len(results), 'filesReachingMarkers': len(hit_files), 'candidateEndpointsReachingMarkers': len(rows),
       'perFile': {f: v for f, v in sorted(hit_files.items())}, 'rows': rows}
print(json.dumps(out, indent=1))
