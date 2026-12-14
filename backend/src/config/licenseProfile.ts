// Selected once at module load. Never take this from a request, tenant or installation.
export function localSandbox(env: NodeJS.ProcessEnv) {
  if (!env.WMPC_LICENSE_SANDBOX) return false;
  if (
    env.WMPC_LICENSE_SANDBOX !== 'local-v1' ||
    env.NODE_ENV !== 'test' ||
    env.DEPLOYMENT_ENVIRONMENT !== 'test' ||
    env.VITEST !== 'true' ||
    !/^postgresql:\/\/wmpc:[a-f0-9]{64}@127\.0\.0\.1:\d+\/wmpc_license_sandbox$/.test(
      env.DATABASE_URL ?? '',
    ) ||
    !/^redis:\/\/127\.0\.0\.1:\d+$/.test(env.REDIS_URL ?? '') ||
    env.LICENSE_PUBLIC_ORIGIN !== 'https://sandbox.windels.invalid'
  )
    throw new Error('Invalid local licensing sandbox profile');
  return true;
}

export const sandbox = localSandbox(process.env);
export const licensePrefix = sandbox ? 'WIND-TEST' : 'WIND';
export const licensePattern = new RegExp(`^${licensePrefix}(-[A-Z2-7]{4}){8}$`);
