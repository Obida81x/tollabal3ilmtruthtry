import { sql } from "drizzle-orm";
import {
  mysqlTable,
  int,
  varchar,
  text,
  datetime,
} from "drizzle-orm/mysql-core";
import { usersTable } from "./users";

export const adminApplicationsTable = mysqlTable("admin_applications", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  age: int("age").notNull(),
  contactEmail: varchar("contact_email", { length: 254 }).notNull(),
  notes: text("notes"),
  reasons: text("reasons").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  reviewedById: int("reviewed_by_id").references(() => usersTable.id),
  reviewedAt: datetime("reviewed_at", { fsp: 3 }),
  createdAt: datetime("created_at", { fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`),
});
