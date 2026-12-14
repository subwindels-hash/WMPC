// Dedicated process so Node reads the test CA before loading fetch.
import { createInterface } from 'node:readline';
import { InstallationClient } from '../typescript/src/installation';

const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const config = JSON.parse((await lines.next()).value);
if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(config.origin)) throw Error();
const keys = (await crypto.subtle.generateKey('Ed25519', false, ['sign', 'verify'])) as CryptoKeyPair;
config.publicKey = (await crypto.subtle.exportKey('jwk', keys.publicKey)).x;
const client = new InstallationClient(config, (bytes) =>
  crypto.subtle.sign('Ed25519', keys.privateKey, bytes),
);
console.log(JSON.stringify({ result: client.descriptor() }));
for await (const line of lines) {
  const [method, args] = JSON.parse(line);
  try {
    const [first, second, third] = args;
    let result: unknown;
    switch (method) {
      case 'activate':
        result = await client.activate(first, second);
        break;
      case 'release':
        await client.release(first, second, third);
        break;
      case 'check':
        result = await client.check(first, second);
        break;
      case 'download': {
        const update = await client.downloadUpdate(first, second, third);
        result = update && { version: update.version, bytes: Buffer.from(update.bytes).toString('base64') };
        break;
      }
      default:
        throw Error();
    }
    console.log(JSON.stringify({ result: result ?? null }));
  } catch {
    console.log(JSON.stringify({ error: true }));
  }
}
