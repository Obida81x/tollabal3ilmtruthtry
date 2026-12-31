// لقطة موحدة للقراءة فقط. جميع الأسماء ثابتة أو خاضعة للتحقق من المخطط.
import { isDeepStrictEqual } from "node:util";
const tables = [
  "users",
  "settings",
  "posts",
  "post_likes",
  "post_comments",
  "stories",
  "story_views",
  "room_assets",
  "chat_groups",
  "chat_messages",
  "pinned_groups",
  "direct_messages",
  "meetings",
  "books",
  "tests",
  "test_questions",
  "test_attempts",
  "fatawa",
  "fatwa_notifications",
  "mufti_assignments",
  "admin_applications",
  "member_blocks",
  "saved_posts",
  "community_cases",
  "moderated_comments",
  "member_preferences",
  "site_counts",
];
const temporary = [
  "user_tokens",
  "mobile_push",
  "password_resets",
  "email_changes",
  "auth_limits",
  "session",
];
function name(n, quote) {
  if (!/^[a-z][a-z0-9_]*$/.test(n)) throw Error("Unsafe identifier");
  return quote + n + quote;
}
const mq = (n) => name(n, "`"),
  pq = (n) => name(n, '"');
function value(v, type) {
  if (v == null) return null;
  if (type === "tinyint") return Number(v);
  if (type === "bigint") return String(v);
  if (type === "datetime")
    return new Date(v).toISOString().slice(0, 23).replace("T", " ");
  if (type === "date")
    return v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  if (type === "json") return JSON.stringify(v);
  return v;
}
export async function transfer(
  src,
  dst,
  { apply = false, includeSessions = false } = {},
) {
  const queue = includeSessions
    ? [...tables, ...temporary.slice(0, -1)]
    : tables;
  const totals = {};
  await src.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    await src.query("SET LOCAL TIME ZONE 'UTC'");
    await dst.query("SET time_zone='+00:00'");
    await dst.query(
      "SET SESSION sql_mode='STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION,NO_AUTO_VALUE_ON_ZERO'",
    );
    const [[version]] = await dst.query("SELECT version FROM tollab_schema");
    if (version?.version !== 1) throw Error("Schema mismatch");
    const { rows: known } = await src.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'",
    );
    const unknown = known
      .map((x) => x.table_name)
      .filter((x) => ![...tables, ...temporary].includes(x));
    if (unknown.length)
      throw Error("Review unmapped public tables: " + unknown.join(","));
    const next = [];
    await dst.beginTransaction();
    try {
      for (const table of [
        ...tables,
        ...temporary.slice(0, -1),
        "web_sessions",
        "email_locks",
      ]) {
        const [rows] = await dst.query(
          "SELECT 1 FROM " + mq(table) + " LIMIT 1",
        );
        if (rows.length) throw Error("Nonempty destination: " + table);
      }
      for (const table of queue) {
        const [columns] = await dst.execute(
          "SELECT COLUMN_NAME AS col,DATA_TYPE AS typ,COLUMN_KEY AS idx,EXTRA AS extra FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? ORDER BY ordinal_position",
          [table],
        );
        const cols = columns.filter(
          (c) => !c.extra.includes("STORED GENERATED"),
        );
        const keys = cols.filter((c) => c.idx === "PRI").map((c) => c.col);
        const fields = cols.map((c) => c.col);
        const original = (
          await src.query(
            "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1",
            [table],
          )
        ).rows.map((c) => c.column_name);
        if (
          !keys.length ||
          !isDeepStrictEqual([...fields].sort(), original.sort())
        )
          throw Error("Column mismatch: " + table);
        const serial = cols.find((c) => c.extra.includes("auto_increment"));
        if (serial) {
          const seq = (
            await src.query("SELECT pg_get_serial_sequence($1,$2) AS seq", [
              "public." + table,
              serial.col,
            ])
          ).rows[0]?.seq;
          if (seq) {
            if (!/^public\.[a-z0-9_]+$/.test(seq))
              throw Error("Unexpected sequence");
            const last = Number(
              (await src.query("SELECT last_value FROM " + seq)).rows[0]
                .last_value,
            );
            if (!Number.isSafeInteger(last) || last >= 2147483647)
              throw Error("ID range: " + table);
            next.push([table, last + 1]);
          }
        }
        const sql =
          "SELECT " +
          fields.map(pq).join(",") +
          " FROM public." +
          pq(table) +
          " ORDER BY " +
          keys.map(pq).join(",");
        await src.query("DECLARE tollab_batch NO SCROLL CURSOR FOR " + sql);
        let count = 0;
        while (true) {
          const { rows } = await src.query(
            "FETCH FORWARD 100 FROM tollab_batch",
          );
          if (!rows.length) break;
          const normalized = (r) => cols.map((c) => value(r[c.col], c.typ));
          const data = rows.map(normalized);
          const params = data
            .map(() => "(" + fields.map(() => "?").join(",") + ")")
            .join(",");
          const [result] = await dst.execute(
            "INSERT INTO " +
              mq(table) +
              " (" +
              fields.map(mq).join(",") +
              ") VALUES " +
              params,
            data.flat(),
          );
          if (result.warningStatus || result.affectedRows !== rows.length)
            throw Error("Copy warning: " + table);
          const where = keys.map((k) => mq(k) + "=?").join(" AND ");
          const [copied] = await dst.execute(
            "SELECT " +
              fields.map(mq).join(",") +
              " FROM " +
              mq(table) +
              " WHERE " +
              rows.map(() => "(" + where + ")").join(" OR "),
            rows.flatMap((r) =>
              keys.map((k) => normalized(r)[fields.indexOf(k)]),
            ),
          );
          const stable = (rs) => rs.map((x) => JSON.stringify(x)).sort();
          if (!isDeepStrictEqual(stable(data), stable(copied.map(normalized))))
            throw Error("Read-back mismatch: " + table);
          count += rows.length;
        }
        await src.query("CLOSE tollab_batch");
        const [[check]] = await dst.query(
          "SELECT COUNT(*) AS n FROM " + mq(table),
        );
        if (Number(check.n) !== count) throw Error("Count mismatch: " + table);
        totals[table] = count;
      }
      if (apply) await dst.commit();
      else await dst.rollback();
    } catch (e) {
      await dst.rollback();
      throw e;
    }
    // لا نخفض عدادات الجداول عند وجود فجوات نتيجة حذف سجلات قديمة.
    if (apply)
      for (const [table, n] of next)
        await dst.query("ALTER TABLE " + mq(table) + " AUTO_INCREMENT=" + n);
    return totals;
  } finally {
    await src.query("ROLLBACK");
  }
}
