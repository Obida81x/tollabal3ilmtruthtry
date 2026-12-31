import { run } from "@workspace/db";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireUser } from "../lib/auth";
import { Router, type RequestHandler, type Response } from "express";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
const router = Router(),
  api = "https://api.turath.io/",
  files = "https://files.turath.io/";
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ـً-ٰٟ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي");
type Book = {
  id: number;
  title: string;
  pages: number;
  author: string;
  category: string;
  pdf: boolean;
  key: string;
};
// لا نمرر بيانات المستخدم أو كلمات البحث إلى تراث
async function read(url: string, max: number) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(45000),
    redirect: "error",
  });
  if (!r.ok || !r.body) throw Error("Turath unavailable");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of Readable.fromWeb(r.body as any)) {
    size += chunk.length;
    if (size > max * 1048576) throw Error("Oversize response");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function snapshot() {
  const { DatabaseSync } = await import("node:sqlite");
  const bytes = await read(files + "data-v4.sqlite", 48);
  if (bytes.toString("ascii", 0, 15) !== "SQLite format 3")
    throw Error("Invalid catalog");
  const dir = await mkdtemp(join(tmpdir(), "turath-")),
    path = join(dir, "index.db");
  try {
    await writeFile(path, bytes, { mode: 0o600 });
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      db.exec("PRAGMA trusted_schema=OFF;PRAGMA query_only=ON");
      const names = (table: "cats" | "authors") =>
        new Map(
          db
            .prepare("SELECT id,json FROM " + table)
            .all()
            .map((r) => [
              Number(r.id),
              String(JSON.parse(String(r.json)).name || ""),
            ]),
        );
      const authors = names("authors"),
        cats = names("cats"),
        books: Book[] = [];
      for (const row of db.prepare("SELECT id,json FROM books").all()) {
        const b = JSON.parse(String(row.json)),
          title = String(b.name || ""),
          category = cats.get(b.cat_id) || "أخرى",
          author = authors.get(b.author_id) || "";
        if (title && b.page_count > 0)
          books.push({
            id: Number(row.id),
            title,
            category,
            author,
            pages: Number(b.page_count),
            pdf: !!b.has_pdf,
            key: fold([title, author, category].join(" ")),
          });
      }
      if (!books.length) throw Error("Empty catalog");
      const compare = new Intl.Collator("ar").compare;
      books.sort((a, b) => compare(a.title, b.title));
      return {
        books,
        categories: [...new Set(books.map((b) => b.category))].sort(compare),
        map: new Map(books.map((b) => [b.id, b])),
      };
    } finally {
      db.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
let current: Awaited<ReturnType<typeof snapshot>> | undefined,
  pending: ReturnType<typeof snapshot> | undefined,
  expiry = 0;
async function catalog() {
  if (!pending && Date.now() > expiry) {
    pending = snapshot()
      .then((data) => {
        expiry = Date.now() + 86400000;
        return (current = data);
      })
      .catch((e) => {
        expiry = Date.now() + 30000;
        console.warn("Turath", e.message);
        if (current) return current;
        throw e;
      })
      .finally(() => {
        pending = undefined;
      });
  }
  if (current) return current;
  if (!pending) throw Error("Retry later");
  return pending;
}
const cache = new Map<string, { until: number; data: Promise<unknown> }>();
let active = 0,
  downloads = 0;
async function cached<T>(
  key: string,
  limit: number,
  fn: () => Promise<T>,
): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.data as Promise<T>;
  if (active >= 8) throw Error("Busy");
  active++;
  const data = fn();
  cache.set(key, { until: Date.now() + 900000, data });
  const keys = [...cache.keys()].filter((k) => k[0] === key[0]);
  if (keys.length > limit) cache.delete(keys[0]!);
  try {
    return await data;
  } catch (e) {
    cache.delete(key);
    throw e;
  } finally {
    active--;
  }
}
function details(b: Book) {
  return cached("b" + b.id, 10, async () => {
    const { meta, indexes } = JSON.parse(
      (
        await read(api + "book?id=" + b.id + "&include=indexes&ver=3", 16)
      ).toString(),
    );
    if (Number(meta?.id) !== b.id) throw Error("Invalid metadata");
    const toc = (indexes?.headings || [])
      .filter(
        (h: any) =>
          h.title &&
          Number.isInteger(h.page) &&
          h.page >= 1 &&
          h.page <= b.pages,
      )
      .map((h: any) => ({ title: String(h.title), page: h.page }));
    const pdf = meta.pdf_links,
      parts: string[] = [];
    if (Array.isArray(pdf?.files))
      for (const file of pdf.files) {
        if (typeof file !== "string" || !file.toLowerCase().endsWith(".pdf"))
          continue;
        const path = [pdf.root || "", file]
          .join("/")
          .split("/")
          .filter(Boolean);
        if (!path.some((x) => x === "." || x === ".." || x.includes("\\")))
          parts.push(files + "pdf/" + path.map(encodeURIComponent).join("/"));
      }
    return { toc, parts, info: String(meta.info || "") };
  });
}
const plain = ({ key, ...b }: Book) => b;
const str = (s: unknown) =>
  typeof s === "string" ? s.trim().slice(0, 120) : "";
function fail(res: Response) {
  if (res.headersSent) res.destroy();
  else
    res
      .status(503)
      .set("Retry-After", "30")
      .json({ error: "تعذر تحميل المحتوى من تراث" });
}
// لكل طبعة مفتاح مستقل. غياب المفتاح يعني أن الكتاب ظاهر للجميع.
const prefix = "turath:hidden:";
const mainOnly: RequestHandler = async (req, res, next) => {
  try {
    const role = await run(db,
      sql`SELECT id FROM users WHERE id=${req.userId} AND is_active AND is_admin AND is_main_admin`,
    );
    if (!role.rows.length) {
      res.sendStatus(403);
      return;
    }
    next();
  } catch {
    fail(res);
  }
};
async function accessible(id: number) {
  const b = (await catalog()).map.get(id);
  if (!b) return;
  const hidden = await run(db,
    sql`SELECT 1 FROM settings WHERE \`key\`=${prefix + b.id}`,
  );
  return hidden.rows.length ? undefined : b;
}
router.put("/turath/manage/:id", requireUser, mainOnly, async (req, res) => {
  try {
    const id = Number(req.params.id),
      hidden = req.body?.hidden;
    if (!Number.isSafeInteger(id) || id <= 0 || typeof hidden !== "boolean") {
      res.sendStatus(400);
      return;
    }
    if (!(await catalog()).map.has(id)) {
      res.sendStatus(404);
      return;
    }
    const key = prefix + id;
    if (hidden)
      await run(db,
        sql`INSERT INTO settings(\`key\`,value) VALUES(${key},'1') ON DUPLICATE KEY UPDATE value='1'`,
      );
    else await run(db,sql`DELETE FROM settings WHERE \`key\`=${key}`);
    res.json({ id, hidden });
  } catch {
    fail(res);
  }
});
// يُطبّق الحجب قبل عد النتائج وتقسيم الصفحات، حتى لو تعذّر تحميل الإعدادات نفشل بأمان.
function listBooks(hiddenOnly: boolean): RequestHandler {
  return async (req, res) => {
    try {
      const snapshot = await catalog();
      const rows = await run(db,
        sql`SELECT \`key\` FROM settings WHERE \`key\` LIKE 'turath:hidden:%'`,
      );
      const ids = new Set(
        rows.rows.map((row) => Number(String(row.key).slice(prefix.length))),
      );
      const books = snapshot.books.filter((b) => ids.has(b.id) === hiddenOnly);
      const used = new Set(books.map((b) => b.category));
      const categories = snapshot.categories.filter((c) => used.has(c)),
        q = fold(str(req.query.q)),
        words = q.split(/\s+/).filter(Boolean),
        cat = str(req.query.cat),
        offset = Math.max(0, parseInt(str(req.query.offset), 10) || 0);
      const list = books.filter(
        (b) =>
          (!cat || cat === b.category) &&
          (req.query.pdf !== "1" || b.pdf) &&
          words.every((w) => b.key.includes(w)),
      );
      if (q)
        list.sort(
          (a, b) => Number(b.key.startsWith(q)) - Number(a.key.startsWith(q)),
        );
      res.json({
        categories,
        total: books.length,
        count: list.length,
        items: list.slice(offset, offset + 20).map(plain),
      });
    } catch {
      fail(res);
    }
  };
}
router.get("/turath", listBooks(false));
router.get("/turath/manage/hidden", requireUser, mainOnly, listBooks(true));
router.get("/turath/:id", async (req, res) => {
  try {
    const b = await accessible(Number(req.params.id));
    if (!b) {
      res.sendStatus(404);
      return;
    }
    const { info, toc, parts } = await details(b);
    res.json({
      ...plain(b),
      info,
      toc,
      parts: parts.map((_, i) => "/api/turath/" + b.id + "/pdf/" + (i + 1)),
    });
  } catch {
    fail(res);
  }
});
router.get("/turath/:id/page/:n", async (req, res) => {
  try {
    const b = await accessible(Number(req.params.id)),
      n = Number(req.params.n);
    if (!b || !Number.isInteger(n) || n < 1 || n > b.pages) {
      res.sendStatus(404);
      return;
    }
    res.json(
      await cached("p" + b.id + "-" + n, 120, async () => {
        const row = JSON.parse(
          (
            await read(api + "page?book_id=" + b.id + "&pg=" + n + "&ver=3", 1)
          ).toString(),
        );
        if (typeof row.text !== "string") throw Error("Missing page");
        const m =
          typeof row.meta === "string" ? JSON.parse(row.meta) : row.meta;
        return {
          text: row.text,
          heading: Array.isArray(m?.headings) ? m.headings.join(" • ") : "",
          volume: String(m?.vol || ""),
          printed: String(m?.page || ""),
        };
      }),
    );
  } catch {
    fail(res);
  }
});
router.get("/turath/:id/pdf/:part", async (req, res) => {
  if (downloads >= 4) {
    res.sendStatus(429);
    return;
  }
  downloads++;
  try {
    const b = await accessible(Number(req.params.id)),
      part = Number(req.params.part);
    if (!b || !Number.isInteger(part) || part < 1) {
      res.sendStatus(404);
      return;
    }
    const url = (await details(b)).parts[part - 1];
    if (!url) {
      res.sendStatus(404);
      return;
    }
    const stop = new AbortController();
    res.once("close", () => stop.abort());
    const r = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.any([stop.signal, AbortSignal.timeout(300000)]),
    });
    if (
      !r.ok ||
      !r.body ||
      !r.headers.get("content-type")?.startsWith("application/pdf")
    )
      throw Error("Invalid PDF");
    res.attachment("Turath-" + b.id + "-" + part + ".pdf");
    res.set("X-Content-Type-Options", "nosniff");
    const size = r.headers.get("content-length");
    if (size && !r.headers.has("content-encoding"))
      res.set("Content-Length", size);
    await pipeline(Readable.fromWeb(r.body as any), res);
  } catch {
    fail(res);
  } finally {
    downloads--;
  }
});
export default router;
