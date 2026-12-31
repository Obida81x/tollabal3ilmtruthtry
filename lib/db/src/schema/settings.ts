import { sql } from "drizzle-orm";
import {
  int,
  mysqlTable,
  varchar,
  text,
  datetime,
} from "drizzle-orm/mysql-core";

export const settingsTable = mysqlTable("settings", {
  id: int("id").autoincrement().primaryKey(),
  key: varchar("key", { length: 64 }).notNull().unique(),
  value: text("value").notNull(),
  updatedAt: datetime("updated_at", { fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`),
});
