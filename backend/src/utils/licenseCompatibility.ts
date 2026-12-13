import { z } from 'zod';

// Runtime versions may have fewer components than Windels release numbers.
const version = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){0,3}$/, 'Use 1–4 numeric version components');
function compare(a: string, b: string) {
  const x = a.split('.').map(Number),
    y = b.split('.').map(Number);
  for (let i = 0; i < 4; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
const rule = z
  .strictObject({
    kind: z.enum(['PHP', 'WORDPRESS', 'OS', 'BROWSER', 'DEPENDENCY']),
    name: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[\p{L}\p{N}_.+@/() -]+$/u)
      .optional(),
    min: version.optional(),
    before: version.optional(),
    status: z.enum(['TESTED', 'UNSUPPORTED']),
    optional: z.boolean().optional(),
  })
  .superRefine((r, ctx) => {
    if (Boolean(r.name) !== ['OS', 'BROWSER', 'DEPENDENCY'].includes(r.kind))
      ctx.addIssue({ code: 'custom', message: 'Name only OS, browser and dependency rules', path: ['name'] });
    if (r.optional && r.kind !== 'DEPENDENCY')
      ctx.addIssue({ code: 'custom', message: 'Only dependencies can be optional' });
    if (r.before && compare(r.min ?? '0', r.before) >= 0)
      ctx.addIssue({ code: 'custom', message: 'Upper bound must exceed minimum', path: ['before'] });
  });
const resource = z.int().min(1).max(2147483647).optional();
export const compatibilityInput = z
  .strictObject({
    rules: z.array(rule).max(32),
    memoryMiB: resource,
    storageMiB: resource,
    cores: z.int().min(1).max(4096).optional(),
    notes: z.string().trim().min(1).max(600).optional(),
    testedOn: z.iso
      .date()
      .refine((d) => d <= new Date().toISOString().slice(0, 10), 'Test date cannot be in the future')
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.rules.length && !v.memoryMiB && !v.storageMiB && !v.cores && !v.notes)
      ctx.addIssue({ code: 'custom', message: 'Add at least one requirement' });
    for (const [i, a] of v.rules.entries()) {
      for (const b of v.rules.slice(0, i)) {
        if (a.kind !== b.kind || a.name?.toLowerCase() !== b.name?.toLowerCase()) continue;
        const disjoint =
          (a.before && compare(a.before, b.min ?? '0') <= 0) || (b.before && compare(b.before, a.min ?? '0') <= 0);
        if (!disjoint || !!a.optional !== !!b.optional)
          ctx.addIssue({
            code: 'custom',
            path: ['rules', i],
            message: 'Use non-overlapping ranges and consistent dependency requirements',
          });
      }
    }
  });
