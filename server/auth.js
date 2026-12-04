// Admin sign-in: email + password, stateless signed session cookie.
// Passwords are never stored: only a salted scrypt hash. Sessions are an HMAC-signed, expiring value in an
// HttpOnly cookie; changing a user's password hash signs that user out everywhere.
import crypto from "node:crypto";

const N = 65536, R = 8, P = 1, KEYLEN = 32; // scrypt cost (~64 MB, ~150 ms): slow for an attacker, fine for one owner
const scrypt = (password, salt, n, r, p) =>
  new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, KEYLEN, { N: n, r, p, maxmem: 256 * 1024 * 1024 }, (e, key) => (e ? reject(e) : resolve(key)))
  );

export const MIN_PASSWORD = 12;
export const isHash = (s) => typeof s === "string" && /^scrypt\$\d+\$\d+\$\d+\$[\w-]+\$[\w-]+$/.test(s);

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, N, R, P);
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password, stored) {
  try {
    const [, n, r, p, salt, key] = stored.split("$");
    const got = await scrypt(password, Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p));
    const want = Buffer.from(key, "base64url");
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch {
    return false;
  }
}

// Used when the email is unknown, so a wrong email and a wrong password take the same time and give the same answer.
let dummy;
export async function dummyVerify(password) {
  dummy ||= await hashPassword("not-a-real-password-for-timing-only");
  await verifyPassword(password, dummy);
  return false;
}

/** Ties a session to the user's current password hash: change the password and old sessions stop working. */
export const fingerprint = (hash) => crypto.createHash("sha256").update(hash).digest("base64url").slice(0, 12);

/** For accounts configured with a plain ADMIN_PASSWORD: a keyed (HMAC) fingerprint, so it is stable across server instances
 *  (each instance salts its own hash differently) and cannot be used to guess the password from a stolen cookie. */
export const plainFingerprint = (password, secret) => crypto.createHmac("sha256", secret).update("pw:" + password).digest("base64url").slice(0, 12);

const hmac = (body, secret) => crypto.createHmac("sha256", secret).update(body).digest("base64url");

export function signSession(data, secret) {
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${body}.${hmac(body, secret)}`;
}

export function readSession(token, secret) {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(hmac(body, secret));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(body, "base64url").toString());
    return d && typeof d.e === "string" && d.exp > Date.now() ? d : null;
  } catch {
    return null;
  }
}

export function readCookie(req, name) {
  for (const part of (req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}
