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

export const booksTable = mysqlTable(
  "books",
  {
    id: int("id").autoincrement().primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    author: varchar("author", { length: 120 }).notNull(),
    description: text("description"),
    coverImageUrl: text("cover_image_url"),
    fileUrl: text("file_url").notNull(),
    pages: int("pages"),
    language: varchar("language", { length: 32 }).notNull(),
    category: varchar("category", { length: 60 }).notNull(),
    createdAt: datetime("created_at", { fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => ({
    categoryIdx: index("books_category_idx").on(t.category),
  }),
);

export const insertBookSchema = createInsertSchema(booksTable).omit({
  id: true,
  createdAt: true,
});
export type InsertBook = z.infer<typeof insertBookSchema>;
export type Book = typeof booksTable.$inferSelect;
