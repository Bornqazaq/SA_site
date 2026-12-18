// Small helpers around D1.

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const fail = (status: number, message: string): never => { throw new HttpError(status, message); };

// Put right after an UPDATE/DELETE inside a batch: if that statement changed no rows, the batch is undone.
export const mustChange = (db: D1Database) => db.prepare('INSERT INTO write_guard(changed) VALUES (changes())');

// Runs statements as one transaction. If a mustChange guard fires, throws 409 with `conflict`.
export async function atomic(db: D1Database, statements: D1PreparedStatement[], conflict = 'Данные изменились. Обнови страницу и повтори.') {
  try {
    await db.batch([...statements, db.prepare('DELETE FROM write_guard')]);
  } catch (error) {
    if (String(error).includes('CHECK constraint failed')) fail(409, conflict);
    throw error;
  }
}
