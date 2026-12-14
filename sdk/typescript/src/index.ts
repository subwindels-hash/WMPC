import { WmpcClient, WmpcApiError } from './runtime.js';
import type { WmpcClientOptions } from './runtime.js';
import { WmpcOperations } from './operations.js';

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
export { installationUse } from './licensing.js';
export { InstallationClient } from './installation.js';
export type { Binding, InstallationConfig, InstallationDecision } from './installation.js';
export { verifyLicenseWebhook } from './webhook.js';
