import { useState } from 'react';
import { useApp } from '../store';
import { Button, Field } from '../components/ui';
import { Logo } from '../components/Logo';

// Login or first owner setup. Only shown when the server runs with AUTH_ENABLED=1. There is no registration.
export function AuthPage({ setup }: { setup: boolean }) {
  const app = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  let lastLogin = 'nurbek'; try { lastLogin = localStorage.getItem('roadmap.login') || lastLogin; } catch { /* ignore */ }
  return (
    <main className="grid min-h-svh place-items-center p-6">
      <section className="panel flex w-full max-w-sm flex-col gap-4">
        <Logo size={64} />
        <h1 className="text-2xl uppercase">{setup ? 'Аккаунт владельца' : 'Вход'}</h1>
        <p className="text-muted">Два закрытых аккаунта. Регистрации нет.</p>
        <form className="flex flex-col gap-3" onSubmit={async event => {
          event.preventDefault(); setBusy(true); setError('');
          const data = new FormData(event.currentTarget), username = String(data.get('username')).trim();
          try {
            await app.api(setup ? '/api/setup' : '/api/login', 'POST', {
              username, password: data.get('password'), displayName: String(data.get('displayName') || 'Нурбек').trim(), setupCode: data.get('setupCode') || undefined });
            try { localStorage.setItem('roadmap.login', username); } catch { /* ignore */ }
            await app.init();
          } catch (err: any) { setError(err.message); setBusy(false); }
        }}>
          {setup && <Field label="Имя"><input className="input" name="displayName" required maxLength={60} defaultValue="Нурбек" autoComplete="nickname" /></Field>}
          <Field label="Логин"><input className="input" name="username" required minLength={3} maxLength={32} autoComplete="username" defaultValue={lastLogin} /></Field>
          <Field label="Пароль"><input className="input" type="password" name="password" required minLength={setup ? 10 : 1} maxLength={256} autoFocus={!setup} autoComplete={setup ? 'new-password' : 'current-password'} /></Field>
          {setup && app.authInfo.setupCode && <Field label="Код установки" help="Его печатает скрипт деплоя. Нужен один раз, чтобы чужой не занял аккаунт владельца."><input className="input" name="setupCode" required maxLength={128} autoComplete="off" /></Field>}
          {error && <div role="alert" className="text-sm text-neg">{error}</div>}
          <Button variant="primary" type="submit" disabled={busy} className="w-full">{setup ? 'Создать аккаунт' : 'Войти'}</Button>
        </form>
      </section>
    </main>
  );
}
