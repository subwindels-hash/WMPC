/** Professional service listings are part of the canonical catalog, not a parallel seed. */
import { importDemoCatalog } from '../src/services/demoCatalog.service.js';
importDemoCatalog().then(report => console.log('[seed-professional-services]', report)).catch(error => { console.error(error); process.exitCode = 1; });
