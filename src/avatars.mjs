// Profile photos. One file per user inside the data folder, never under public/.
// The file name is built from the numeric user id only; the type comes from the
// real file signature, not from the client.
import { mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const TYPES = { png:'image/png', jpg:'image/jpeg', webp:'image/webp' };

export class AvatarError extends Error { constructor(status, message) { super(message); this.status = status; } }

export function imageType(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length >= 12 && buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export function createAvatars(dataDir) {
  const dir = path.join(dataDir, 'avatars');
  const id = value => { const n = Number(value); if (n !== 1 && n !== 2) throw new AvatarError(404, 'Аватар не найден.'); return n; };
  const file = (userId, ext) => path.join(dir, 'user-' + id(userId) + '.' + ext);
  const find = userId => {
    for (const ext of Object.keys(TYPES)) {
      try { const stat = statSync(file(userId, ext)); if (stat.isFile()) return { ext, path:file(userId, ext), version:Math.round(stat.mtimeMs) }; } catch {}
    }
    return null;
  };
  function remove(userId) {
    for (const ext of Object.keys(TYPES)) { try { unlinkSync(file(userId, ext)); } catch {} }
  }
  function save(userId, base64) {
    if (typeof base64 !== 'string' || !base64) throw new AvatarError(400, 'Нужна картинка.');
    const raw = base64.replace(/^data:[^,]*,/, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) throw new AvatarError(400, 'Картинка повреждена.');
    const buffer = Buffer.from(raw, 'base64');
    if (buffer.length > AVATAR_MAX_BYTES) throw new AvatarError(413, 'Фото больше 2 МБ.');
    const ext = imageType(buffer);
    if (!ext) throw new AvatarError(415, 'Аватар может быть только фото: PNG, JPEG или WebP.');
    mkdirSync(dir, { recursive:true });
    const target = file(userId, ext), temp = target + '.tmp';
    writeFileSync(temp, buffer);
    remove(userId);
    renameSync(temp, target);
    return find(userId).version;
  }
  function read(userId) {
    const found = find(userId);
    if (!found) throw new AvatarError(404, 'Аватар не найден.');
    return { type:TYPES[found.ext], data:readFileSync(found.path) };
  }
  return { version:userId => find(userId)?.version ?? null, save, remove, read };
}
