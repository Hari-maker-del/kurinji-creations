import { execFileSync } from "node:child_process";

/** Fresh database for every run: stub + migrations + fixtures. */
export default function globalSetup() {
  if (process.env.KC_E2E_KEEP_DB === "1") return;
  execFileSync("./e2e/stack/db.sh", { stdio: "inherit" });
}
