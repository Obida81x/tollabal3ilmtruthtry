import { sql } from "drizzle-orm";
import {
  mysqlTable,
  char,
  text,
  datetime,
  int,
  varchar,
  index,
} from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const chatGroupsTable = mysqlTable(
  "chat_groups",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    gender: varchar("gender", { length: 16 }).notNull(),
    coverImageUrl: text("cover_image_url"),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    genderIdx: index("chat_groups_gender_idx").on(t.gender),
  }),
);

export const chatMessagesTable = mysqlTable(
  "chat_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    groupId: int("group_id")
      .notNull()
      .references(() => chatGroupsTable.id, { onDelete: "cascade" }),
    userId: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    content: text("content")
      .notNull()
      .default(sql`('')`),
    assetId: char("asset_id", { length: 36 }).unique(),
    audioUrl: text("audio_url"),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    groupIdx: index("chat_messages_group_idx").on(t.groupId),
    createdIdx: index("chat_messages_created_idx").on(t.createdAt),
  }),
);

export const insertChatGroupSchema = createInsertSchema(chatGroupsTable).omit({
  id: true,
  createdAt: true,
});
export const insertChatMessageSchema = createInsertSchema(
  chatMessagesTable,
).omit({ id: true, createdAt: true });
export type InsertChatGroup = z.infer<typeof insertChatGroupSchema>;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type ChatGroup = typeof chatGroupsTable.$inferSelect;
export type ChatMessage = typeof chatMessagesTable.$inferSelect;
