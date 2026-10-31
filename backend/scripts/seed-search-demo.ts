/** Compatibility entry point. The canonical transactional importer owns all demo seeds. */
import { importDemoCatalog } from '../src/services/demoCatalog.service.js';
importDemoCatalog().then(report => console.log('[seed-search-demo]', report)).catch(error => { console.error(error); process.exitCode = 1; });
