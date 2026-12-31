import { sql } from "drizzle-orm";
import {
  mysqlTable,
  text,
  datetime,
  int,
  varchar,
  index,
} from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const meetingsTable = mysqlTable(
  "meetings",
  {
    id: int("id").autoincrement().primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    scholar: varchar("scholar", { length: 120 }).notNull(),
    kind: varchar("kind", { length: 16 }).notNull(),
    videoUrl: text("video_url"),
    liveUrl: text("live_url"),
    scheduledFor: datetime("scheduled_for", { fsp: 3 }),
    durationMinutes: int("duration_minutes"),
    coverImageUrl: text("cover_image_url"),
    createdByUserId: int("created_by_user_id").references(() => usersTable.id, {
      onDelete: "set null",
    }),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    kindIdx: index("meetings_kind_idx").on(t.kind),
    scheduledIdx: index("meetings_scheduled_idx").on(t.scheduledFor),
  }),
);

export const insertMeetingSchema = createInsertSchema(meetingsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertMeeting = z.infer<typeof insertMeetingSchema>;
export type Meeting = typeof meetingsTable.$inferSelect;
