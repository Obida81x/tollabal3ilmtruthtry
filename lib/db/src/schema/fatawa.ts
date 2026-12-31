import { sql } from "drizzle-orm";
import {
  mysqlTable,
  text,
  datetime,
  int,
  boolean,
  varchar,
  index,
} from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const fatawaTable = mysqlTable(
  "fatawa",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    muftiId: int("mufti_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    questionText: text("question_text").notNull(),
    category: varchar("category", { length: 100 }).notNull(),
    isAnonymous: boolean("is_anonymous").notNull().default(false),
    answerText: text("answer_text"),
    answerAudioUrl: text("answer_audio_url"),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    answeredAt: datetime("answered_at", { fsp: 3 }),
  },
  (t) => ({
    userIdx: index("fatawa_user_idx").on(t.userId),
    muftiIdx: index("fatawa_mufti_idx").on(t.muftiId),
    statusIdx: index("fatawa_status_idx").on(t.status),
  }),
);

export const fatwaNotificationsTable = mysqlTable(
  "fatwa_notifications",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    fatwaId: int("fatwa_id")
      .notNull()
      .references(() => fatawaTable.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 50 }).notNull(),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    userIdx: index("fatwa_notifications_user_idx").on(t.userId),
    fatwaIdx: index("fatwa_notifications_fatwa_idx").on(t.fatwaId),
  }),
);

export const muftiAssignmentsTable = mysqlTable(
  "mufti_assignments",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" })
      .unique(),
    assignedBy: int("assigned_by")
      .notNull()
      .references(() => usersTable.id),
    assignedAt: datetime("assigned_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => ({
    userIdx: index("mufti_assignments_user_idx").on(t.userId),
    activeIdx: index("mufti_assignments_active_idx").on(t.isActive),
  }),
);

export const insertFatwaSchema = createInsertSchema(fatawaTable).omit({
  id: true,
  createdAt: true,
});
export type InsertFatwa = z.infer<typeof insertFatwaSchema>;
export type Fatwa = typeof fatawaTable.$inferSelect;
export type FatwaNotification = typeof fatwaNotificationsTable.$inferSelect;
export type MuftiAssignment = typeof muftiAssignmentsTable.$inferSelect;
