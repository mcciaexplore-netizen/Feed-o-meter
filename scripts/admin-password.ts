/**
 * Set a new password for an admin who is locked out. Stop the app first (close its window), then:
 *   RESET-ADMIN-PASSWORD.bat          or          npm run app:admin-password -- someone@mcciapune.com
 */
import fs from "node:fs";
import { dataPath } from "../src/mock/mode";
import { hashPassword } from "../src/mock/password";
import { MIN_PASSWORD_LENGTH, buildProductionSeed } from "../src/mock/productionSeed";
import { openSqlite } from "../src/mock/sqlite";
import { ask, askNewPassword } from "./lib/prompt";

process.env.MCCIA_MODE = "production";

async function main() {
  const file = dataPath("mccia.db");
  if (!fs.existsSync(file)) {
    console.log(`\n  There is no database yet (${file}). Run START-APP.bat first.\n`);
    process.exit(1);
  }
  const store = openSqlite(file, () => buildProductionSeed({ name: "", email: "", password: "" }));
  try {
    const users = store.data.admin_users;
    console.log("\n  People who can sign in:");
    for (const u of users) console.log(`   - ${u.email} (${u.role}${u.is_active ? "" : ", switched off"})`);
    console.log("\n  Make sure the app is stopped before you continue.\n");
    const email = process.argv[2] ?? (await ask("  Email of the person: "));
    const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      console.log(`\n  Nobody is called ${email}. Nothing was changed.\n`);
      process.exit(1);
    }
    const password = await askNewPassword(MIN_PASSWORD_LENGTH);
    user.password_hash = hashPassword(password);
    user.is_active = true;
    store.data.admin_tokens = store.data.admin_tokens.filter((t) => t.admin_user_id !== user.id); // sign them out everywhere
    store.save(store.data);
    console.log(`\n  Done. ${user.email} can sign in with the new password.\n`);
  } finally {
    store.close();
  }
}

main()
  .then(() => process.exit(0)) // do not wait for the terminal to be released
  .catch((err) => {
    console.error("\n  Stopped:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
