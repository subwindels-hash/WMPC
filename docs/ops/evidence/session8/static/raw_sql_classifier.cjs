// Session 8 — static classification of every $queryRawUnsafe / $executeRawUnsafe call under backend/src.
// Read-only. Usage (from repo root): node docs/ops/evidence/session8/static/raw_sql_classifier.cjs
// Classes: CONST = SQL is a string literal or template without substitutions (no interpolation);
//          INTERP = template literal with ${...} (validator rule 2 bans these);
//          BUILDER = SQL is produced by a function call or identifier (needs manual review);
//          CONCAT = SQL built with + (review).
const ts = require('/home/user/WMPC/backend/node_modules/typescript');
const fs = require('fs');
const path = require('path');
const root = path.resolve(process.argv[2] || '/home/user/WMPC/backend/src');
const files = [];
(function walk(d) {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.ts$/.test(n)) files.push(p);
  }
})(root);
const rows = [];
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  if (!/RawUnsafe/.test(text)) continue;
  const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
        /^\$(queryRawUnsafe|executeRawUnsafe)$/.test(node.expression.name.text)) {
      const arg = node.arguments[0];
      let cls, detail = '';
      if (!arg) cls = 'NONE';
      else if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) cls = 'CONST';
      else if (ts.isTemplateExpression(arg)) {
        cls = 'INTERP';
        detail = arg.templateSpans.map((s) => s.expression.getText(sf)).join(' | ');
      } else if (ts.isBinaryExpression(arg)) { cls = 'CONCAT'; detail = arg.getText(sf); }
      else { cls = 'BUILDER'; detail = arg.getText(sf); }
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      const args = node.arguments.slice(1).map((a) => a.getText(sf)).join(', ');
      rows.push({ file: path.relative(process.cwd(), f), line: line + 1, method: node.expression.name.text, cls, detail: detail.slice(0, 160), params: args.slice(0, 160) });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}
const counts = {};
for (const r of rows) counts[r.cls] = (counts[r.cls] || 0) + 1;
console.log(JSON.stringify({ total: rows.length, byClass: counts, sites: rows }, null, 2));
