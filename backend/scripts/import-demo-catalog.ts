import { importDemoCatalog } from '../src/services/demoCatalog.service.js';
importDemoCatalog({ dryRun: process.argv.includes('--dry-run') }).then(r => console.log(JSON.stringify(r,null,2))).catch(e => { console.error(e); process.exitCode=1; });
