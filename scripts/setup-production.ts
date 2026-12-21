/**
 * First-time setup of a real installation. Run by START-APP.bat when it is needed, or by hand: npm run app:setup
 *
 *  1. creates the database (data/mccia.db) with the three templates and your first admin (the password is stored only as a
 *     hash; it is never written to any file)
 *  2. writes .env.production.local: the registration portal key (made here), the web address, the port, and the
 *     Development Team API settings if you have them
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { APP_NAME } from "../src/lib/brand";
import { isSecureBase } from "../src/lib/secureUrl";
import { dataPath } from "../src/mock/mode";
import { MIN_PASSWORD_LENGTH, buildProductionSeed } from "../src/mock/productionSeed";
import { openSqlite } from "../src/mock/sqlite";
import { ask, askNewPassword } from "./lib/prompt";

process.env.MCCIA_MODE = "production";
const ENV_FILE = path.resolve(process.cwd(), ".env.production.local");
/** The Development Team's address: .../session/validate/ (API 1) and .../response/save/ (API 2) are added to it. */
const DEVTEAM_DOC_ADDRESS = "https://mcciapune.com/events/api/feedback";

async function main() {
  console.log(`\n  ${APP_NAME}: first-time setup\n  ------------------------------`);

  const dbFile = dataPath("mccia.db");
  if (fs.existsSync(dbFile)) {
    console.log("  The database already exists, so the first admin was made earlier.");
    console.log("  Forgot the password? Run RESET-ADMIN-PASSWORD.bat.\n");
  } else {
    console.log("  Who will be the first administrator? You can add more people later in the Team screen.\n");
    const name = await ask("  Name [Administrator]: ", { fallback: "Administrator" });
    let email = "";
    while (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) email = await ask("  Email (used to sign in): ");
    const password = await askNewPassword(MIN_PASSWORD_LENGTH);
    const store = openSqlite(dbFile, () => buildProductionSeed({ name, email, password }));
    store.close();
    console.log(`\n  Done. ${email} can sign in. The database is ${dbFile}\n`);
  }

  if (fs.existsSync(ENV_FILE)) {
    console.log("  Settings file .env.production.local already exists, so it was left as it is.\n");
    return;
  }
  console.log("  A few settings. Press Enter to skip any you do not know yet.\n");
  const base = (
    await ask("  Public web address, e.g. https://feedometer.mcciapune.com (Enter = this PC's address): ")
  ).replace(/\/+$/, "");
  const port = await ask("  Port [3000]: ", { fallback: "3000" });
  // the address the Development Team gave us (their document says .../api/feedback, the address given later has /events/), so Enter accepts it
  let devUrl = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const typed = (
      await ask(
        `  Development Team API address for emailed feedback links [${DEVTEAM_DOC_ADDRESS}] (type none to skip): `,
        {
          fallback: DEVTEAM_DOC_ADDRESS,
        },
      )
    ).replace(/\/+$/, "");
    devUrl = typed.toLowerCase() === "none" ? "" : typed;
    if (!devUrl || isSecureBase(devUrl)) break;
    console.log("  That address must start with https:// (every link carries a secret token). Please try again.");
    devUrl = "";
  }
  const devKey = devUrl ? await ask("  Development Team app key (Enter = none): ") : "";
  const portalKey = crypto.randomBytes(24).toString("base64url");

  const lines = [
    `# Made by the ${APP_NAME} setup. Keep this file private: it holds keys. Never commit or email it.`,
    `MCCIA_PORT=${/^\d+$/.test(port) ? port : "3000"}`,
    "# the key the registration portal sends in the X-API-Key header",
    `PORTAL_API_KEY=${portalKey}`,
    ...(base ? [`NEXT_PUBLIC_APP_BASE_URL=${base}`] : []),
    ...(devUrl ? [`DEVTEAM_API_BASE_URL=${devUrl}`] : []),
    ...(devKey ? [`DEVTEAM_APP_KEY=${devKey}`] : []),
    "",
  ];
  fs.writeFileSync(ENV_FILE, lines.join("\n"), { mode: 0o600 });
  console.log("\n  Settings saved in .env.production.local");
  console.log(`  Registration portal key (give this to the portal team): ${portalKey}\n`);
}

main()
  .then(() => process.exit(0)) // do not wait for the terminal to be released
  .catch((err) => {
    console.error("\n  Setup stopped:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
