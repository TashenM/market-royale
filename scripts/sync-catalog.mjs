// Copies the catalog's symbol list to the edge functions, so the tick refreshes prices for every stock the Trade tab
// shows. Run on deploy (and locally after editing web/js/catalog.js).
import { writeFileSync } from "node:fs";
const { ALL, CRYPTO } = await import(new URL("../web/js/catalog.js", import.meta.url));
writeFileSync(new URL("../supabase/functions/_shared/catalog.ts", import.meta.url),
  `// Generated from web/js/catalog.js by scripts/sync-catalog.mjs. Don't edit by hand.\nexport const CATALOG: string[] = ${JSON.stringify(ALL)};\nexport const CRYPTO: string[] = ${JSON.stringify(CRYPTO)};\n`);
console.log(`catalog: ${ALL.length} stocks, ${CRYPTO.length} coins`);
