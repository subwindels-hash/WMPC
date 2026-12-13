import { InstallationClient, type InstallationConfig } from '../src/installation';

// Server side. Keep the private key in host storage across restarts.
export function connect(config: InstallationConfig, key: CryptoKey) {
  return new InstallationClient(config, (bytes) => crypto.subtle.sign('Ed25519', key, bytes));
}

// Use the descriptor in My Licenses first. Save the returned binding.
export async function pair(client: InstallationClient, approval: unknown, requestId: string) {
  return client.activate(approval, requestId);
}

export async function check(client: InstallationClient, binding: Awaited<ReturnType<typeof pair>>) {
  const decision = await client.check(binding, '1.2.0');
  return decision.use; // allow | deny | unavailable
}
