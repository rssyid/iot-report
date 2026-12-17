import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { ensureTmatAccuracyTables } from "../src/lib/tmat-accuracy-ddl";

async function main() {
  console.log("Migrating tmat_accuracy tables...");
  await ensureTmatAccuracyTables();
  console.log("TMAT accuracy tables migration completed successfully!");
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
