export const targets = {
  licenses: 1_000_000,
  sellers: 1_000,
  replicas: 2,
  steady: { seconds: 1800, checks: 500, activations: 50 },
  burst: { seconds: 60, checks: 1000, activations: 100 },
} as const;
