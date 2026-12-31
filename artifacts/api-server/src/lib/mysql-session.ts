import session from "express-session";
import { pool } from "@workspace/db";

// جلسة الويب منفصلة عن رمز العضو. يظل التحقق من الرمز في identify إلزامياً.
export class MySqlStore extends session.Store {
  private expiry(data: session.SessionData) {
    return data.cookie.expires
      ? new Date(data.cookie.expires)
      : new Date(Date.now() + 30 * 86400000);
  }
  get(
    sid: string,
    done: (err: unknown, data?: session.SessionData | null) => void,
  ) {
    pool
      .execute(
        "SELECT payload FROM web_sessions WHERE sid=? AND expires_at>NOW(3)",
        [sid],
      )
      .then(([rows]) => {
        const row = (rows as { payload: string }[])[0];
        return row ? JSON.parse(row.payload) : null;
      })
      .then((data) => done(null, data), done);
  }
  set(
    sid: string,
    data: session.SessionData,
    done: (err?: unknown) => void = () => {},
  ) {
    const body = JSON.stringify(data),
      expiry = this.expiry(data);
    pool
      .execute(
        "INSERT INTO web_sessions(sid,payload,expires_at) VALUES(?,?,?) ON DUPLICATE KEY UPDATE payload=?,expires_at=?",
        [sid, body, expiry, body, expiry],
      )
      .then(() => done(), done);
  }
  touch(
    sid: string,
    data: session.SessionData,
    done: (err?: unknown) => void = () => {},
  ) {
    pool
      .execute(
        "UPDATE web_sessions SET expires_at=? WHERE sid=? AND expires_at>NOW(3)",
        [this.expiry(data), sid],
      )
      .then(() => done(), done);
  }
  destroy(sid: string, done: (err?: unknown) => void = () => {}) {
    pool
      .execute("DELETE FROM web_sessions WHERE sid=?", [sid])
      .then(() => done(), done);
  }
}
