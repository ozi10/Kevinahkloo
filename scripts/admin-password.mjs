#!/usr/bin/env node
// Makes the value for ADMIN_PASSWORD_HASH. Run it in your own Terminal (the password is typed hidden):
//   node scripts/admin-password.mjs
// Then put the printed line in Vercel (Settings -> Environment Variables). The password itself is never saved anywhere.
import readline from "node:readline";
import { hashPassword, MIN_PASSWORD } from "../server/auth.js";

function ask(prompt) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) { // piped input (e.g. a script): read one line
      const rl = readline.createInterface({ input: process.stdin }); rl.once("line", (l) => { rl.close(); resolve(l); }); return;
    }
    process.stdout.write(prompt);
    let value = "";
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding("utf8");
    const onData = (ch) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off("data", onData); process.stdout.write("\n"); return resolve(value); }
        if (c === "\u0003") process.exit(130);
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1); else value += c;
      }
    };
    process.stdin.on("data", onData);
  });
}

const pw = await ask(`Choose a password (at least ${MIN_PASSWORD} characters): `);
if (pw.length < MIN_PASSWORD) { console.error(`Too short: use at least ${MIN_PASSWORD} characters.`); process.exit(1); }
if (process.stdin.isTTY) { const again = await ask("Type it again: "); if (again !== pw) { console.error("The two entries do not match."); process.exit(1); } }
console.log("\nAdd this to your environment variables (keep it private):\n");
console.log("ADMIN_PASSWORD_HASH=" + (await hashPassword(pw)));
console.log("\nAlso set ADMIN_EMAIL to the email you will sign in with, and SESSION_SECRET to 32+ random characters (openssl rand -hex 32).");
