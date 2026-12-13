import { dispatchLicenseNotices } from '../../src/services/licenseNotice.service.js';

// Exit exactly between the durable inbox commit and SMTP acceptance. No real
// mail is sent. The parent owns the disposable database and recovery assertions.
const db = new URL(process.env.DATABASE_URL!);
const tenant = Number(process.argv[2]);
if (
  !process.send ||
  process.env.NODE_ENV !== 'test' ||
  process.env.WMPC_LICENSE_RACES !== '1' ||
  db.hostname !== '127.0.0.1' ||
  db.pathname !== '/wmpc_license_test' ||
  !Number.isSafeInteger(tenant) ||
  tenant <= 0
)
  throw Error('Local licensing race harness required');
void dispatchLicenseNotices(tenant, 1, async () => process.exit(87)).then(() => process.exit(1));
