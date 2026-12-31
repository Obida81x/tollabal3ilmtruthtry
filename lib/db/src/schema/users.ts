import { sql } from "drizzle-orm";
import {
  mysqlTable,
  int,
  text,
  datetime,
  varchar,
  index,
  boolean,
} from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = mysqlTable(
  "users",
  {
    id: int("id").autoincrement().primaryKey(),
    username: varchar("username", { length: 32 }).notNull().unique(),
    displayName: varchar("display_name", { length: 60 }).notNull(),
    email: varchar("email", { length: 254 }).unique(),
    gender: varchar("gender", { length: 16 }).notNull(),
    country: text("country"),
    bio: text("bio"),
    avatarUrl: text("avatar_url"),
    isAdmin: boolean("is_admin").notNull().default(false),
    isMainAdmin: boolean("is_main_admin").notNull().default(false),
    isMufti: boolean("is_mufti").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    passwordHash: text("password_hash").notNull(),
    passwordSalt: text("password_salt").notNull(),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    usernameIdx: index("users_username_idx").on(t.username),
    emailIdx: index("users_email_idx").on(t.email),
    genderIdx: index("users_gender_idx").on(t.gender),
  }),
);

export const userTokensTable = mysqlTable(
  "user_tokens",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    expiresAt: datetime("expires_at", { fsp: 3 }).notNull(),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    tokenHashIdx: index("user_tokens_hash_idx").on(t.tokenHash),
    userIdx: index("user_tokens_user_idx").on(t.userId),
    expiresIdx: index("user_tokens_expires_idx").on(t.expiresAt),
  }),
);

export type UserToken = typeof userTokensTable.$inferSelect;

export const passwordResetsTable = mysqlTable(
  "password_resets",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: int("attempts").notNull().default(0),
    expiresAt: datetime("expires_at", { fsp: 3 }).notNull(),
    consumedAt: datetime("consumed_at", { fsp: 3 }),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    userIdx: index("password_resets_user_idx").on(t.userId),
    expiresIdx: index("password_resets_expires_idx").on(t.expiresAt),
  }),
);

export const insertUserSchema = createInsertSchema(usersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
export type PasswordReset = typeof passwordResetsTable.$inferSelect;

// بداية عدادات الحماية: المفتاح بصمة مؤقتة بدل حفظ اسم الحساب أو عنوان الشبكة.
export const authLimitsTable = mysqlTable(
  "auth_limits",
  {
    bucket: varchar("bucket", { length: 64 }).primaryKey(),
    attempts: int("attempts").notNull().default(0),
    expiresAt: datetime("expires_at", { fsp: 3 }).notNull(),
  },
  (table) => [index("auth_limits_expiry").on(table.expiresAt)],
);
// نهاية عدادات الحماية
