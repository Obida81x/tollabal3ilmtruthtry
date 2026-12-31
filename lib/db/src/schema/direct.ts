import {
  mysqlTable,
  char,
  int,
  varchar,
  text,
  datetime,
  index,
  check,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
// جدول مستقل عن رسائل الحلقات.
export const directMessagesTable = mysqlTable(
  "direct_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    assetId: char("asset_id", { length: 36 }).unique(),
    senderId: int("sender_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    recipientId: int("recipient_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    section: varchar("section", { length: 16 }).notNull(),
    content: text("content").notNull(),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    index("dm_outbox").on(t.senderId, t.section, t.recipientId, t.id),
    index("dm_inbox").on(t.recipientId, t.section, t.senderId, t.id),
    check(
      "direct_messages_section_check",
      sql`${t.section} in ('male','female')`,
    ),
    check(
      "direct_messages_content_check",
      sql`char_length(trim(${t.content})) between 1 and 1000`,
    ),
    check("direct_messages_check", sql`${t.senderId} <> ${t.recipientId}`),
  ],
);
