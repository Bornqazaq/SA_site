// Password hashing for Workers.
// The Node server uses scrypt (node:crypto). Workers have WebCrypto, which has PBKDF2 but no scrypt,
// so here we use PBKDF2-HMAC-SHA256. 100 000 iterations is the most Cloudflare allows in production.
// The iteration count is saved inside the hash, so it can be changed later without breaking old passwords.
// Old scrypt hashes from the Node database do not verify here: set the passwords again after moving.

const ITERATIONS = 100_000;
const encoder = new TextEncoder();

export const toHex = (bytes: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');

export const randomHex = (bytes = 32) => toHex(crypto.getRandomValues(new Uint8Array(bytes)));

export async function sha256(text: string) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

async function derive(password: string, salt: string, iterations: number) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations }, key, 256);
  return toHex(bits);
}

export async function hashPassword(password: string) {
  const salt = randomHex(16);
  return { salt, hash: `pbkdf2-sha256$${ITERATIONS}$${await derive(password, salt, ITERATIONS)}` };
}

export async function verifyPassword(password: string, salt: string, stored: string) {
  const [algorithm, iterations, expected] = stored.split('$');
  if (algorithm !== 'pbkdf2-sha256' || !expected) return false;
  return sameText(await derive(password, salt, Number(iterations)), expected);
}

// Compare without stopping at the first different character.
export function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
