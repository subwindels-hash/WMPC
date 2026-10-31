/**
 * Scheduled product publication sweep (Product Management Engine §3/§8).
 * Publishes products whose status=SCHEDULED and scheduled_at has passed.
 * The claim is a guarded conditional update inside the service, so running
 * this in both the API process and a worker cannot double-publish.
 */
import { publishDueScheduledProducts } from '../services/vendorProduct.service.js';

export async function runProductScheduleSweep(): Promise<{ published: number }> {
  return publishDueScheduledProducts(new Date());
}
