import { WmpcClient, WmpcApiError } from './runtime';
import type { WmpcClientOptions } from './runtime';
import { WmpcOperations } from './operations';

export { WmpcClient, WmpcApiError, WmpcOperations };
export type { WmpcClientOptions };

/**
 * Convenience facade: one object exposing both the low-level client and the
 * full generated operation surface.
 */
export class Wmpc {
  readonly client: WmpcClient;
  readonly operations: WmpcOperations;

  constructor(opts?: ConstructorParameters<typeof WmpcClient>[0]) {
    this.client = new WmpcClient(opts);
    this.operations = new WmpcOperations(this.client);
  }
}

export default Wmpc;
export { installationUse } from './licensing';
export { InstallationClient } from './installation';
export type { Binding, InstallationConfig, InstallationDecision } from './installation';
export { verifyLicenseWebhook } from './webhook';
