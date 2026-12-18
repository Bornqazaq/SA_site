// Profile photos in D1. Same checks as ../../src/avatars.mjs: the type comes from the real file signature.
// A D1 row can hold at most 2 000 000 bytes, so the limit here is 1.5 MB instead of the Node server's 2 MB.
import { fail } from './db.ts';

export const AVATAR_MAX_BYTES = 1.5 * 1024 * 1024;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;

export function imageType(bytes: Uint8Array): keyof typeof TYPES | null {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, i) => bytes[i] === b)) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes.length >= 12 && text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp';
  return null;
}

export function createAvatars(db: D1Database) {
  const id = (value: unknown) => {
    const n = Number(value);
    if (n !== 1 && n !== 2) fail(404, 'Аватар не найден.');
    return n;
  };

  async function version(userId: number) {
    const found = await db.prepare('SELECT version FROM avatars WHERE user_id=?').bind(id(userId)).first<{ version: number }>();
    return found?.version ?? null;
  }

  async function save(userId: number, base64: unknown) {
    if (typeof base64 !== 'string' || !base64) fail(400, 'Нужна картинка.');
    const raw = (base64 as string).replace(/^data:[^,]*,/, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) fail(400, 'Картинка повреждена.');
    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0)); } catch { return fail(400, 'Картинка повреждена.'); }
    if (bytes.length > AVATAR_MAX_BYTES) fail(413, 'Фото больше 1,5 МБ.');
    const ext = imageType(bytes);
    if (!ext) fail(415, 'Аватар может быть только фото: PNG, JPEG или WebP.');
    const stamp = Date.now();
    await db.prepare('INSERT OR REPLACE INTO avatars VALUES(?,?,?,?)').bind(id(userId), TYPES[ext!], bytes, stamp).run();
    return stamp;
  }

  async function remove(userId: number) {
    await db.prepare('DELETE FROM avatars WHERE user_id=?').bind(id(userId)).run();
  }

  async function read(userId: unknown) {
    const found = await db.prepare('SELECT type,data FROM avatars WHERE user_id=?').bind(id(userId)).first<{ type: string; data: ArrayLike<number> }>();
    if (!found) fail(404, 'Аватар не найден.');
    return { type: found!.type, data: new Uint8Array(found!.data) };
  }

  return { version, save, remove, read };
}
