import {
  pgTable, uuid,
  serial,
  integer,
  varchar,
  text,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
// جدول مستقل عن رسائل الحلقات.
export const directMessagesTable = pgTable(
  "direct_messages",
  {
    id: serial("id").primaryKey(),
    assetId: uuid("asset_id"),
    senderId: integer("sender_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    recipientId: integer("recipient_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    section: varchar("section", { length: 16 }).notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("dm_outbox").on(t.senderId, t.section, t.recipientId, t.id.desc()),
    index("dm_inbox").on(t.recipientId, t.section, t.senderId, t.id.desc()),
    check(
      "direct_messages_section_check",
      sql`${t.section} in ('male','female')`,
    ),
    check(
      "direct_messages_content_check",
      sql`char_length(btrim(${t.content})) between 1 and 1000`,
    ),
    check("direct_messages_check", sql`${t.senderId} <> ${t.recipientId}`),
  ],
);
