import { sql } from "drizzle-orm";
import {
  mysqlTable,
  text,
  datetime,
  int,
  varchar,
  json,
  index,
  boolean,
} from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const testsTable = mysqlTable("tests", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  level: varchar("level", { length: 24 }).notNull(),
  subject: varchar("subject", { length: 32 }).notNull().default("aqeedah"),
  createdByUserId: int("created_by_user_id"),
  createdAt: datetime("created_at", { fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`),
});

export const testQuestionsTable = mysqlTable(
  "test_questions",
  {
    id: int("id").autoincrement().primaryKey(),
    testId: int("test_id")
      .notNull()
      .references(() => testsTable.id, { onDelete: "cascade" }),
    prompt: text("prompt").notNull(),
    options: json("options").$type<string[]>().notNull(),
    correctIndex: int("correct_index").notNull(),
    explanation: text("explanation"),
    order: int("order").notNull().default(0),
  },
  (t) => ({
    testIdx: index("test_questions_test_idx").on(t.testId),
  }),
);

export const testAttemptsTable = mysqlTable(
  "test_attempts",
  {
    id: int("id").autoincrement().primaryKey(),
    testId: int("test_id")
      .notNull()
      .references(() => testsTable.id, { onDelete: "cascade" }),
    userId: int("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    score: int("score").notNull(),
    totalQuestions: int("total_questions").notNull(),
    completedAt: datetime("completed_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    userIdx: index("test_attempts_user_idx").on(t.userId),
    testIdx: index("test_attempts_test_idx").on(t.testId),
  }),
);

export const insertTestSchema = createInsertSchema(testsTable).omit({
  id: true,
  createdAt: true,
});
export const insertTestQuestionSchema = createInsertSchema(
  testQuestionsTable,
).omit({ id: true });
export const insertTestAttemptSchema = createInsertSchema(
  testAttemptsTable,
).omit({ id: true, completedAt: true });

export type Test = typeof testsTable.$inferSelect;
export type TestQuestion = typeof testQuestionsTable.$inferSelect;
export type TestAttempt = typeof testAttemptsTable.$inferSelect;
export type InsertTest = z.infer<typeof insertTestSchema>;
export type InsertTestQuestion = z.infer<typeof insertTestQuestionSchema>;
export type InsertTestAttempt = z.infer<typeof insertTestAttemptSchema>;
