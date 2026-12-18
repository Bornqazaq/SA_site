// Small fetch wrapper for the Node API. Errors carry the HTTP status so callers can react to 401 and 409.
export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

export async function api<T = any>(route: string, method = 'GET', data?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(route, {
      method, credentials: 'same-origin',
      headers: data ? { 'Content-Type': 'application/json' } : undefined,
      body: data ? JSON.stringify(data) : undefined
    });
  } catch {
    throw new ApiError('Сервер недоступен. Проверь, что локальный сервер запущен.');
  }
  // The dev proxy answers 502/504 with an empty or plain-text body when the Node server is not running.
  const body = await response.json().catch(() => null);
  if (!body) throw new ApiError(response.status >= 500
    ? 'Сервер API не отвечает (' + response.status + '). Запусти в корне проекта: npm start'
    : 'Сервер вернул пустой ответ (' + response.status + ').', response.status);
  if (!response.ok) throw new ApiError(body.error || 'Не удалось выполнить запрос.', response.status);
  return body;
}
