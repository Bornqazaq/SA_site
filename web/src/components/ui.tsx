import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { cx } from '../util';
import { useDialogFocus } from '../dialog';
import { play } from '../sound';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger'; small?: boolean; icon?: string;
};
export function Button({ variant = 'default', small, icon, children, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={cx('btn', variant !== 'default' && 'btn-' + variant, small && 'btn-sm', className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children && <span>{children}</span>}
    </button>
  );
}
export function IconButton({ icon, label, onClick, className }: { icon: string; label: string; onClick: () => void; className?: string }) {
  return <button type="button" className={cx('btn btn-icon', className)} title={label} aria-label={label} onClick={onClick}><Icon name={icon} /></button>;
}

export function Field({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {help && <small className="text-dim">{help}</small>}
    </label>
  );
}

// Centered modal window with a fade and a small rise. Closes on Escape and on a click outside.
export function Modal({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  useEffect(() => { play('open'); return () => play('close'); }, []);
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .15 }}>
      <motion.div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
        className={cx('w-full max-h-[90svh] overflow-auto rounded-md border border-line2 bg-panel p-6 shadow-2xl outline-none', wide ? 'max-w-3xl' : 'max-w-lg')}
        initial={{ y: 16, scale: .98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 8, scale: .98 }} transition={{ duration: .18 }}>
        <div className="mb-4 flex items-center gap-3">
          <h2 className="flex-1 text-xl uppercase">{title}</h2>
          <IconButton icon="x" label="Закрыть диалог" onClick={close} />
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

// Form inside a modal. onSave gets the form data; a thrown error is shown under the fields.
export function FormDialog({ title, close, onSave, submit = 'Сохранить', extra, children }: {
  title: string; close: () => void; onSave: (data: FormData) => Promise<unknown> | unknown; submit?: string; extra?: ReactNode; children: ReactNode;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={title} close={close}>
      <form className="flex flex-col gap-4" onSubmit={async event => {
        event.preventDefault(); setBusy(true); setError('');
        try { await onSave(new FormData(event.currentTarget)); close(); }
        catch (err: any) { setError(err.message); setBusy(false); }
      }}>
        {children}
        {error && <div role="alert" className="text-neg text-sm">{error}</div>}
        <div className="flex flex-wrap justify-end gap-2">
          {extra}
          <Button variant="ghost" onClick={close}>Отмена</Button>
          <Button variant="primary" type="submit" disabled={busy}>{submit}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function ConfirmDialog({ title, message, accept, danger, close }: { title: string; message: string; accept: string; danger?: boolean; close: (ok: boolean) => void }) {
  return (
    <Modal title={title} close={() => close(false)}>
      <p className="mb-5 text-[#d4d4d4]">{message}</p>
      <div className="flex justify-end gap-2">
        <Button onClick={() => close(false)}>Назад</Button>
        <Button variant={danger ? 'danger' : 'primary'} autoFocus onClick={() => close(true)}>{accept}</Button>
      </div>
    </Modal>
  );
}

// Two radio cards: who sees a skill or an event.
export function ScopeChoice({ name, value, options, disabled }: { name: string; value: string; options: [string, string, string][]; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map(([v, title, note]) => (
        <label key={v} className="flex cursor-pointer flex-col gap-0.5 rounded border border-line2 bg-bg2 p-3 has-checked:border-accent">
          <span className="flex items-center gap-2"><input type="radio" name={name} value={v} defaultChecked={value === v} disabled={disabled} /><strong className="text-text">{title}</strong></span>
          <small className="text-dim">{note}</small>
        </label>
      ))}
    </div>
  );
}
