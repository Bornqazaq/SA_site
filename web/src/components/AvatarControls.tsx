import { useRef } from 'react';
import { useApp } from '../store';
import { Button } from './ui';

// Profile photo: photos only. Cropped to a centred square and resized to 256 px before upload.
const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
async function squarePhoto(file: File, size = 256) {
  if (!TYPES.includes(file.type)) throw new Error('Аватар может быть только фото: PNG, JPEG или WebP.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Фото больше 15 МБ.');
  const img = new Image(); img.src = URL.createObjectURL(file);
  try { await img.decode(); } catch { throw new Error('Не удалось открыть фото.'); } finally { URL.revokeObjectURL(img.src); }
  const side = Math.min(img.naturalWidth, img.naturalHeight), canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!; g.imageSmoothingQuality = 'high';
  g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.9);
}

export function AvatarControls() {
  const app = useApp(), file = useRef<HTMLInputElement>(null);
  const run = (job: Promise<unknown>) => job.catch(error => app.toast(error.message, true));
  return (
    <div className="flex flex-wrap gap-2">
      <input ref={file} type="file" accept={TYPES.join(',')} className="sr-only" onChange={event => {
        const picked = event.target.files?.[0]; event.target.value = '';
        if (picked) run(squarePhoto(picked).then(app.setAvatar));
      }} />
      <Button variant="ghost" icon="upload" onClick={() => file.current?.click()}>{app.me?.avatar ? 'Сменить фото' : 'Загрузить фото'}</Button>
      {app.me?.avatar && <Button variant="ghost" icon="trash" onClick={() => run(app.setAvatar(null))}>Убрать фото</Button>}
    </div>
  );
}
