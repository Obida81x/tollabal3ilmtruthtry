// تجربة مستقلة بالكامل. لا نقرأ DATABASE_URL ولا بيانات الأعضاء.
const { PGlite } = require("@electric-sql/pglite");
const mysql = require("mysql2/promise");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const socketPath = process.env.MYSQL_LAB_SOCKET;
const schema = "tollab_lab_" + randomBytes(8).toString("hex");
async function run() {
  if (!socketPath && !process.env.MYSQL_LAB_PORT)
    throw Error(
      "Set MYSQL_LAB_PORT or MYSQL_LAB_SOCKET for a local test server",
    );
  const db = await mysql.createConnection({
    host: "127.0.0.1",
    ...(process.env.MYSQL_LAB_PUBLIC_KEY
      ? {
          serverPublicKey: require("node:fs").readFileSync(
            process.env.MYSQL_LAB_PUBLIC_KEY,
            "utf8",
          ),
        }
      : {}),
    port: Number(process.env.MYSQL_LAB_PORT || 3306),
    socketPath,
    user: process.env.MYSQL_LAB_USER || "root",
    password: process.env.MYSQL_LAB_PASSWORD || "",
    charset: "utf8mb4",
    timezone: "Z",
  });
  const pg = new PGlite();
  let created = false;
  const query = async (sql, params = []) => (await db.execute(sql, params))[0];
  try {
    const [{ version }] = await query("SELECT VERSION() AS version");
    assert.match(version, /^8\./);
    console.log("MySQL", version);
    await db.query(
      "CREATE DATABASE " +
        schema +
        " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs",
    );
    created = true;
    await db.query("USE " + schema);
    await db.query("SET time_zone='+00:00'");
    await pg.exec(`
 CREATE TABLE users(id serial PRIMARY KEY, username varchar(32) UNIQUE, display_name varchar(60),gender varchar(16),is_admin boolean,is_main_admin boolean,is_active boolean);
 CREATE TABLE posts(id serial PRIMARY KEY,user_id integer REFERENCES users(id),content text,created_at timestamptz);
 CREATE TABLE post_comments(id serial PRIMARY KEY,post_id integer REFERENCES posts(id),user_id integer REFERENCES users(id),content text);
 CREATE TABLE settings(key varchar(64) PRIMARY KEY,value text);
 INSERT INTO users VALUES (11,'one','أحمد','male',true,true,true),(27,'two','عائشة','female',false,false,true),(31,'three','محمد','male',false,false,true),(32,'four','سارة','female',false,false,true),(33,'five','مستخدم',NULL,false,false,true);
 INSERT INTO posts VALUES (200,11,'قراءة في الفقه 📚','2026-01-01 00:30:00+02'),(240,27,'ورد اليوم','2026-06-15 09:11:04+03');
 INSERT INTO post_comments VALUES (81,200,31,'تجربة');
 ALTER SEQUENCE post_comments_id_seq RESTART WITH 82;
 INSERT INTO settings VALUES ('turath:hidden:2348','1');
 `);
    for (const sql of [
      "CREATE TABLE users(id INT AUTO_INCREMENT PRIMARY KEY,username VARCHAR(32) UNIQUE, display_name VARCHAR(60),gender VARCHAR(16),is_admin BOOLEAN,is_main_admin BOOLEAN,is_active BOOLEAN)",
      "CREATE TABLE posts(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,content TEXT,created_at DATETIME(3), FOREIGN KEY(user_id) REFERENCES users(id))",
      "CREATE TABLE post_comments(id INT AUTO_INCREMENT PRIMARY KEY,post_id INT,user_id INT,content TEXT, FOREIGN KEY(post_id) REFERENCES posts(id),FOREIGN KEY(user_id) REFERENCES users(id))",
      "CREATE TABLE settings(`key` VARCHAR(64) PRIMARY KEY, value TEXT)",
    ])
      await db.query(sql);
    const selected = {
      users: "id,username,display_name,gender,is_admin,is_main_admin,is_active",
      posts: "id,user_id,content,created_at",
      post_comments: "id,post_id,user_id,content",
      settings: "key,value",
    };
    const normalize = (v) => (typeof v === "boolean" ? Number(v) : v);
    async function compare(table) {
      const fields = selected[table],
        sql = "SELECT " + fields + " FROM " + table + " ORDER BY 1";
      const src = (await pg.query(sql)).rows;
      const dest = await query(sql.replace("key,", "`key`,"));
      assert.deepEqual(
        dest.map(Object.values),
        src.map((row) => Object.values(row).map(normalize)),
      );
    }
    await db.beginTransaction();
    try {
      for (const [table, fields] of Object.entries(selected)) {
        const { rows } = await pg.query("SELECT " + fields + " FROM " + table);
        for (const row of rows) {
          const args = Object.values(row).map(normalize);
          await query(
            "INSERT INTO " +
              table +
              " (" +
              fields.replace("key,", "`key`,") +
              ") VALUES (" +
              args.map(() => "?").join(",") +
              ")",
            args,
          );
        }
        await compare(table);
      }
      await db.commit();
    } catch (e) {
      await db.rollback();
      throw e;
    }
    console.log("PASS copied rows, ids, Arabic, emoji, UTC, relationships");
    const sql = "SELECT id FROM posts WHERE content LIKE ";
    for (const term of ["الفقه", "📚", "غير موجود"]) {
      const args = ["%" + term + "%"];
      assert.deepEqual(
        await query(sql + "?", args),
        (await pg.query(sql + "$1", args)).rows,
      );
    }
    const add =
      "INSERT INTO post_comments(post_id,user_id,content) SELECT p.id,w.id,? FROM posts p JOIN users a ON a.id=p.user_id JOIN users w ON w.id=? WHERE p.id=? AND w.gender IN ('male','female') AND a.gender=w.gender";
    for (const [user, id, expected] of [
      [27, 200, 0],
      [11, 240, 0],
      [33, 200, 0],
      [31, 200, 1],
      [32, 240, 1],
    ]) {
      const args = ["تعليق", user, id];
      const src = await pg.query(
        add.replace("?", "$1").replace("?", "$2").replace("?", "$3") +
          " RETURNING id",
        args,
      );
      const inserted = await query(add, args);
      assert.equal(inserted.affectedRows, expected);
      assert.equal(src.rows.length, expected);
      if (expected) assert.equal(inserted.insertId, src.rows[0].id);
    }
    await compare("post_comments");
    await assert.rejects(
      query("INSERT INTO posts(user_id,content) VALUES(999,'orphan')"),
      { code: "ER_NO_REFERENCED_ROW_2" },
    );
    console.log("PASS search, comment rules, generated IDs, rejected orphan");
    const key = "turath:hidden:2348";
    for (const [id, hide, expected] of [
      [27, false, 1],
      [11, false, 0],
      [11, true, 1],
      [11, true, 1],
    ]) {
      const role = await query(
        "SELECT id FROM users WHERE id=? AND is_main_admin AND is_admin AND is_active",
        [id],
      );
      if (role.length) {
        await query(
          hide
            ? "INSERT INTO settings(`key`,value) VALUES(?,'1') ON DUPLICATE KEY UPDATE value='1'"
            : "DELETE FROM settings WHERE `key`=?",
          [key],
        );
        await pg.query(
          hide
            ? "INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT DO NOTHING"
            : "DELETE FROM settings WHERE key=$1",
          [key],
        );
      }
      await compare("settings");
      assert.equal(
        (await query("SELECT 1 FROM settings WHERE `key`=?", [key])).length,
        expected,
      );
    }
    await db.beginTransaction();
    await query("DELETE FROM settings WHERE `key`=?", [key]);
    await db.rollback();
    await compare("settings");
    console.log("PASS visibility, restore, repeat hide, rollback");
  } finally {
    try {
      if (created) await db.query("DROP DATABASE " + schema);
    } finally {
      await db.end();
      await pg.close();
    }
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
