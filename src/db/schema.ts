import { pgTable, uuid, jsonb } from "drizzle-orm/pg-core";
export const demos = pgTable("demos", {
  id: uuid("id").primaryKey(),
  threads: jsonb("threads").notNull(),
});
