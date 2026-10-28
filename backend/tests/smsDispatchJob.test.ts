import { afterEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ pass: vi.fn().mockResolvedValue({ submitted: 0, polled: 0, unknown: 0, stale: 0 }) }));
vi.mock('../src/services/sms/smsWorker.service.js', () => ({ runSmsWorkerPass: mocks.pass }));
import { startSmsDispatchWorker, stopSmsDispatchWorker } from '../src/jobs/smsDispatch.job.js';
const initial = process.env.WMPC_SMS_WORKER_ENABLED;
afterEach(() => { stopSmsDispatchWorker(); vi.useRealTimers(); mocks.pass.mockClear(); if (initial === undefined) delete process.env.WMPC_SMS_WORKER_ENABLED; else process.env.WMPC_SMS_WORKER_ENABLED = initial; });
describe('SMS dispatch worker lifecycle', () => {
  it('remains off by default and cancels the first scheduled pass on shutdown', async () => {
    vi.useFakeTimers(); delete process.env.WMPC_SMS_WORKER_ENABLED;
    startSmsDispatchWorker(); await vi.advanceTimersByTimeAsync(60_000); expect(mocks.pass).not.toHaveBeenCalled();
    process.env.WMPC_SMS_WORKER_ENABLED = 'true'; startSmsDispatchWorker(); stopSmsDispatchWorker();
    await vi.advanceTimersByTimeAsync(60_000); expect(mocks.pass).not.toHaveBeenCalled();
  });
  it('runs only one initial timer when started twice', async () => {
    vi.useFakeTimers(); process.env.WMPC_SMS_WORKER_ENABLED = 'true'; startSmsDispatchWorker(); startSmsDispatchWorker();
    await vi.advanceTimersByTimeAsync(10_000); expect(mocks.pass).toHaveBeenCalledTimes(1);
  });
});
