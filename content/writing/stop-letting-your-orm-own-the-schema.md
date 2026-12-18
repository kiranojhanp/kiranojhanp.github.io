---
title: "Stop Letting Your ORM Own the Schema"
date: 2026-11-01
updated: 2026-12-18
draft: false
summary: "Prisma, Drizzle, DBML and ZenStack all want to own your schema. Yeti borrows their syntax and exports plain SQL, TypeScript and Zod instead."
aliases:
  - /writing/let-the-schema-be-the-source/
---

Every application has a database schema. In most codebases, it is defined in four places: the database as SQL, the migrations, the ORM models, and the TypeScript types and validators.

Rename a column and everything downstream has to follow: the migration, the ORM model, the types, the validator, the typed queries, the docs. Miss one and no tool reports an error. Make a column nullable and `string` stays in the types until `body.trim()` reaches `null` in production. Add a value to the enum in PostgreSQL and writes succeed in one place while validation fails in another. Tests run SQLite and production runs PostgreSQL, so the same table gets defined twice for two different dialects. The error shows up later, in a request, a report, or a failed deploy, with the cause already far behind.

The usual answer is to add a tool for each copy. An ORM generates a client from its own schema. A migration tool generates SQL. A type generator exports interfaces. A validation library sits beside them. They work, and the copies still disagree.

Prisma made schema files pleasant to edit, then coupled them to Prisma Client. Drizzle made them TypeScript for its query builder. ZenStack moved access control into them. DBML made them documentation. Each one adds integration by widening its scope. The copies are still copies; now the framework owns the original.

I built [Yeti](https://github.com/kiranojhanp/yeti) around a narrower idea: let the schema be the source. Write it once in a `.yeti` file and generate everything else from it: DDL for four databases, plain SQL migrations, TypeScript, Zod, editor diagnostics, diagrams. No runtime, no query builder, and no migration engine.

Yeti is for SQL-first codebases, where queries are written in SQL and typed with something like pgtyped, Kysely codegen, sqlc, or plain TypeScript. It replaces the schema, type, and validator layer; the query layer stays yours. You do not need to know Yeti to follow along.

## Why drift is a reliability problem

Reliability is usually discussed as uptime. For an application it also depends on three other questions: Does the value your code reads match the value the database stores? Is the migration you reviewed the one that actually ran? Does the type in your editor describe the bytes that arrive?

Schema drift breaks all three without an error at the point the mismatch is introduced. A migration makes `body` optional, but the interface still says `string`. A new role is added to the database enum, but TypeScript still has the old union. A column is added in a migration and nobody updates the schema file, so the next generator proposes dropping it.

Keeping separate definitions in sync by hand does not scale. Types, migrations, and validators agree only when they come from the same schema. When they do, changing the schema changes every artifact together, and a mismatch fails during validation instead of in production. That gives three rules:

- One definition per fact
- Deterministic, regenerable outputs from it
- Fail at the step that cannot represent or verify the change

## Write once, export everywhere

The `.yeti` file is the only definition, and everything else is an export from it:

- SQL DDL for PostgreSQL, MySQL, SQLite, or SQL Server
- Plain SQL migrations from diffing two versions (PostgreSQL and SQLite today)
- TypeScript and Zod schemas
- JSON for scripting, editor diagnostics, and an ER diagram

Change a column in `.yeti` and every export changes with it. Most dialect limits stop generation with a diagnostic; exceptions, where an attribute is ignored or behaves differently on a target, are listed at the end.

The outputs are ordinary files. Read the SQL with `psql` or hand it to any runner, commit the types next to your application code, and pipe the JSON into your own scripts. Nothing from Yeti is required at runtime. The generated files keep working if you stop using Yeti, though you would have to translate the `.yeti` source to another schema tool.

## What one schema produces

A small blog across two `.yeti` files:

`base.yeti`:

```yeti
namespace app:

  partial timestamps:
    created_at: timestamp! @default(now())
    updated_at: timestamp! @updated_at

  entity users:
    id: serial @pk
    email: varchar(255)! @unique @email
    name: varchar(80)! @length(2, 80)
    ~timestamps

  view published_posts:
    sql('SELECT id, title, published_at FROM app.posts WHERE published_at IS NOT NULL')
    id: integer!
    title: varchar(200)!
    published_at: timestamp!

  ref posts.author_id > users.id [onDelete: cascade, map: 'posts_author_id_fkey']

  ref posts.id <> tags.id
```

`schema.yeti`:

```yeti
use * from './base'

namespace app:

  entity posts:
    id: serial @pk
    author_id: integer!
    title: varchar(200)! @length(4, 200)
    slug: varchar(120)! @unique @regex('^[a-z0-9-]+$')
    body: text
    published_at: timestamp
    ~timestamps

  entity tags:
    id: serial @pk
    name: varchar(64)! @unique @length(1, 64)
```

`namespace` groups tables; `entity` is a table; `!` is `NOT NULL`; `@` attaches keys, defaults, validation, and documentation; `partial` defines reusable fields and `~name` includes them; `use * from './base'` imports another schema file; `ref` declares a foreign key or relation, and `<>` makes it many-to-many.

`yeti generate schema.yeti --dialect postgres` produces:

```sql
CREATE SCHEMA IF NOT EXISTS "app";

CREATE TABLE "app"."users" (
  "id" SERIAL PRIMARY KEY,
  "email" VARCHAR(255) UNIQUE NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP NOT NULL,
  CONSTRAINT "users_email_email_check" CHECK ("email" ~ '^[^@]+@[^@]+[.][^@]+$'),
  CONSTRAINT "users_name_length_check" CHECK (CHAR_LENGTH("name") >= 2 AND CHAR_LENGTH("name") <= 80)
);

CREATE TABLE "app"."posts" (
  "id" SERIAL PRIMARY KEY,
  "author_id" INTEGER NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "slug" VARCHAR(120) UNIQUE NOT NULL,
  "body" TEXT,
  "published_at" TIMESTAMP,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updated_at" TIMESTAMP NOT NULL,
  CONSTRAINT "posts_title_length_check" CHECK (CHAR_LENGTH("title") >= 4 AND CHAR_LENGTH("title") <= 200),
  CONSTRAINT "posts_slug_regex_check" CHECK ("slug" ~ '^[a-z0-9-]+$')
);

CREATE TABLE "app"."tags" (
  "id" SERIAL PRIMARY KEY,
  "name" VARCHAR(64) UNIQUE NOT NULL,
  CONSTRAINT "tags_name_length_check" CHECK (CHAR_LENGTH("name") >= 1 AND CHAR_LENGTH("name") <= 64)
);

CREATE TABLE "app"."posts_tags" (
  "posts_id" INTEGER NOT NULL,
  "tags_id" INTEGER NOT NULL,
  PRIMARY KEY ("posts_id", "tags_id")
);

CREATE INDEX "posts_tags_tags_id_idx" ON "app"."posts_tags" ("tags_id");

CREATE VIEW "app"."published_posts" AS SELECT id, title, published_at FROM app.posts WHERE published_at IS NOT NULL;

COMMENT ON TABLE "app"."posts_tags" IS 'Many-to-many join for posts and tags.';

ALTER TABLE "app"."posts" ADD CONSTRAINT "posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "app"."users" ("id") ON DELETE CASCADE;

ALTER TABLE "app"."posts_tags" ADD CONSTRAINT "posts_id" FOREIGN KEY ("posts_id") REFERENCES "app"."posts" ("id") ON DELETE CASCADE;
ALTER TABLE "app"."posts_tags" ADD CONSTRAINT "tags_id" FOREIGN KEY ("tags_id") REFERENCES "app"."tags" ("id") ON DELETE CASCADE;
```

The validation attributes became `CHECK` constraints: `@length` emits `CHAR_LENGTH` bounds, `@regex` emits a pattern match, and `@email` emits a basic regex check. The `timestamps` partial expanded into `created_at` and `updated_at` on both `users` and `posts`. `ref posts.id <> tags.id` generated the `posts_tags` join table with a composite primary key, cascade foreign keys, and an index. The view generated `CREATE VIEW`. `@email` only matches a basic pattern, so it is not full email validation; keep stricter rules in the application or the schema.

Change `--dialect` and the same file targets MySQL, SQLite, or SQL Server. Each dialect handles its own types, quoting, enums, and auto-increment syntax. The same schema and dialect produce identical SQL every time.

The same schema also produces TypeScript interfaces:

```ts
// Generated by Yeti

export interface Users {
  id: number;
  email: string;
  name: string;
  created_at: string;
  /** Application-managed update timestamp. */
  updated_at: string;
  posts?: Posts[];
}

export interface Posts {
  id: number;
  author_id: number;
  title: string;
  slug: string;
  body: string | null;
  published_at: string | null;
  created_at: string;
  /** Application-managed update timestamp. */
  updated_at: string;
  author?: Users;
  tags?: Tags[];
}

export interface Tags {
  id: number;
  name: string;
  posts?: Posts[];
}

export interface PublishedPosts {
  readonly id: number;
  readonly title: string;
  readonly published_at: string;
}
```

And with `--zod`, those attributes become runtime validators:

```ts
// Generated by Yeti

import { z } from "zod";

export const Users = z.object({
  id: z.number().int(),
  email: z.string().email(),
  name: z.string().min(2).max(80),
  created_at: z.string(),
  /** Application-managed update timestamp. */
  updated_at: z.string(),
});
export type Users = z.infer<typeof Users>;

export const Posts = z.object({
  id: z.number().int(),
  author_id: z.number().int(),
  title: z.string().min(4).max(200),
  slug: z.string().regex(new RegExp("^[a-z0-9-]+$")),
  body: z.string().nullable(),
  published_at: z.string().nullable(),
  created_at: z.string(),
  /** Application-managed update timestamp. */
  updated_at: z.string(),
});
export type Posts = z.infer<typeof Posts>;

export const Tags = z.object({
  id: z.number().int(),
  name: z.string().min(1).max(64),
});
export type Tags = z.infer<typeof Tags>;

export const PublishedPosts = z.object({
  id: z.number().int(),
  title: z.string(),
  published_at: z.string(),
}).readonly();
export type PublishedPosts = z.infer<typeof PublishedPosts>;
```

Nullable fields become `T | null` in TypeScript and `.nullable()` in Zod. The refs generate optional relationship properties on the TypeScript interfaces; Zod omits relations by default. Validation attributes carry through to Zod as `.min()`/`.max()` and `.regex(...)`, the `@updated_at` lifecycle attribute becomes a JSDoc note, and the view becomes a `readonly` interface and a `.readonly()` schema. `json` becomes `unknown`, because the database does not enforce a shape. These are row schemas, not API contracts; narrow them with `.pick()` and `.omit()` and validate again at the boundary.

The generated types map a SQL timestamp to `string`, which is how JSON serializes it. Drivers like `pg` and `postgres.js` decode timestamp columns to `Date` by default, so configure the parser or transform the value at the boundary. A generated row type describes the schema's column type, not the JavaScript value your driver returns.

Editor completion, diagnostics, the VS Code extension, and the [playground](https://www.kojha.com.np/yeti/playground/) all use the same `.yeti` file, and the playground lets you flip between SQL, TypeScript, and Zod for all four dialects. `yeti pull` introspects an existing database into a `.yeti` file so you can compare it with what is deployed. `yeti diff` proposes migration SQL, but it refuses to guess renames or destructive changes.

Yeti does not include a query layer. Pair the generated types and SQL with the typed query tool you already use: pgtyped or Kysely codegen in TypeScript, sqlc where it fits your stack, or plain SQL.

## Migrations stay plain SQL

A schema tool should produce SQL; it should not become the thing that runs it. Keep migrations as plain `.sql` files applied by a small, dedicated runner. Migration history is the longest-lived part of the system, and plain SQL keeps it readable by every database tool and every new engineer.

[dbmate](https://github.com/amacneil/dbmate) is a good default. One framework-agnostic binary covers PostgreSQL, MySQL, SQLite, and others; migrations are timestamped `.sql` files in `db/migrations`, applied versions are recorded in a `schema_migrations` table, and it can keep a `db/schema.sql` dump current in git.

```sql
-- migrate:up
ALTER TABLE "app"."posts" ADD COLUMN "summary" VARCHAR(280);
-- migrate:down
ALTER TABLE "app"."posts" DROP COLUMN "summary";
```

```bash
dbmate new add_post_summary
yeti diff schema.yeti next.yeti
# paste ALTER TABLE into up/down
dbmate up
```

The migration step is manual: you keep the old and new schema files, paste the generated SQL under the markers, and write the `down` yourself. Renames are never guessed. For an initial schema, the first `yeti generate` is the `up` migration, and the `down` is yours to write, because only you know whether a change can be reversed safely. Do not write a rollback that cannot restore the previous schema.

Already use [Flyway](https://github.com/flyway/flyway) or [Liquibase](https://github.com/liquibase/liquibase)? Keep it. They can apply the same SQL, and the rule carries over: statements stay SQL, and the runner owns history.

Plain SQL migrations do not cover every change on a live database. Adding a column is fine, but changing a column's type is harder, and so is adding a constraint, because old and new versions of the application are serving traffic at the same time.

[pgroll](https://github.com/xataio/pgroll) exists for exactly that problem on PostgreSQL. It performs expand/contract migrations, where old and new schema versions live side by side through views and both sets of clients keep working while data is backfilled. Once old clients drain, you complete the migration; before that, you can roll it back. `pgroll convert` turns a plain SQL migration into pgroll's YAML format when you need those guarantees. Yeti describes the target schema; the runner owns execution, history, and risk.

## It gives you syntax, not an architecture

The syntax is deliberately close to Prisma's schema file and DBML. If you have used either, a `.yeti` file will look familiar: namespaces, entities, fields, attributes, defaults, enums, relations, completion, formatting. A schema language should be pleasant to write and easy to review.

Yeti borrows the syntax, not the ownership model. It does not assume a schema tool should own your application; the output is SQL, TypeScript, and Zod. What you query with, how you run migrations, and the framework around it stay your call.

That is what I mean by developer-friendly: the generated SQL, types, and Zod are ordinary files with no dependency on Yeti. The `.yeti` source is the real lock-in of any schema DSL, because leaving means translating it to another source of truth. Pick it because the trade is worth it.

Put it next to the tools people already use, and the difference comes down to what each tool wants to own.

| Tool | What the schema is for | What ships in your app | What it decides |
| --- | --- | --- | --- |
| **Prisma** | A schema that generates Prisma Client | Prisma Client runtime | Schema syntax, client API, migration workflow |
| **Drizzle** | TypeScript tables for its query builder | `drizzle-orm` runtime | Schema is app code; query API |
| **DBML** | Markup for docs and diagrams | Nothing | Documentation model |
| **ZenStack** | Prisma schema + policies, auth, plugins | ZenStack + Prisma runtimes | Application access model |
| **Atlas** | HCL or SQL schema-as-code with diffing | Nothing at runtime; CLI and registry | Migration history, execution, schema policy |
| **Yeti** | A source that compiles to SQL, types, validators | Nothing | The schema layer only |

**Prisma** proved a schema file can be pleasant to edit. Prisma's schema generates Prisma Client, which sits at the center of its ecosystem. Yeti borrows the schema syntax and exports SQL, TypeScript, and Zod instead. The schema is more separable than it first looks: `prisma migrate diff --script` prints plain SQL, and [prisma-kysely](https://github.com/valtyr/prisma-kysely) emits Kysely types. But if you are not using Prisma Client, you are using the schema tool without the client it was built around. If you want the client, its query API, and its migration workflow, it is a coherent all-in choice.

**Drizzle** defines tables in TypeScript and derives the types from them. Inside a codebase committed to its query builder, that is a strong fit, but it also ties the schema to that runtime; switching databases means rewriting table definitions.

**DBML** is runtime-free schema markup for diagrams and documentation. It has no schema diff, no TypeScript or Zod generation, and no schema-aware language server.

**ZenStack** extends Prisma's schema with access policies, authentication, validation, and plugins. If you want authorization rules written in the schema, it fits that approach. Yeti keeps the schema as a description of the database and leaves authorization in the application.

**Atlas** also treats the schema as code, but it owns more of the workflow: diffing, versioned migrations, applying them, and a registry. If you want one tool to own schema history and execution, Atlas is the stronger choice. Yeti stops at producing SQL, types, and Zod.

None of these is a bad trade. The "Nothing ships" column is not a clear win either: Yeti ships nothing because it does less, and you still choose the query layer, runner, and wiring. The argument here is narrower: pick a tool for the schema layer without also picking the rest of your stack. The [source comparison](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md) goes deeper, feature by feature.

## What changes in practice

```bash
# new schema
yeti validate schema.yeti
yeti generate schema.yeti --dialect postgres -o 001_init.sql
yeti types schema.yeti --zod -o schemas.ts

# existing database
yeti pull --dialect postgres --url "$DATABASE_URL" --schema app -o schema.yeti

# a change
yeti diff schema.yeti next.yeti   # hand the SQL to your runner
```

In CI, `yeti validate`, `yeti format --check`, and `yeti diff` all exit with code `3` when they find something: an invalid schema, formatting drift, or a destructive migration that needs a human decision. Fail the job on any non-zero exit. Run your tests against the database you deploy on as well; SQLite has no real enums and normalizes types, so a green SQLite suite does not validate a PostgreSQL schema.

| | Several copies | One `.yeti` file |
| --- | --- | --- |
| Where it lives | DB catalog, migrations, ORM models, types, validators | One file in the repo |
| Changing a column | Update every copy by hand | Edit once, validate, regenerate |
| TypeScript types | Hand-written or ORM-generated | Generated from the same file |
| Runtime validation | Written separately | Zod from the same schema |
| Migration SQL | Framework or hand-written | `yeti diff` with destructive gating |
| Where errors surface | Runtime or CI | Editor + `validate` + `diff` |
| From existing DB | Rewrite by hand | `yeti pull` |

You do not have to adopt all of it at once, but do not keep two schema definitions. Keeping a Prisma or Drizzle schema beside a `.yeti` file recreates the copies this post is about. Either stay with the ORM or move the schema layer completely. For a SQL-first codebase, you can use `generate` for DDL or `types` for Zod without changing your queries. The libraries are published separately under the `@yeti-org` scope; the CLI is just a thin composition of them.

## The objections

{{< accordion "exclusive" >}}
{{< item "Isn’t this just another ORM?" >}}
No. It has no runtime and never touches your database at query time. It generates SQL, TypeScript, and Zod source files. If you want a query helper, use one beside it; if you want an ORM's runtime features, use an ORM. Yeti replaces the schema layer, not the runtime.
{{< /item >}}

{{< item "My database is already the source of truth." >}}
Keep it that way. `yeti pull` captures the database in a `.yeti` file; commit it, then generate types and Zod from it. Or skip the file and use [Kanel](https://github.com/kristiandupont/kanel) plus Zod, as described in [the PgBuddy post](/writing/you-probably-dont-need-an-orm-in-2026/). The rule is one source, not one direction.
{{< /item >}}

{{< item "Why not just write SQL by hand?" >}}
For three tables and a stable schema, absolutely. Beyond that, repetition in keys, constraints, indexes, enums, and dialect differences is where hand-written copies drift. Yeti leaves room for raw SQL where it belongs: `@check`, view bodies with `sql('...')`, expression and partial indexes, and plugin hooks. The generated SQL is ordinary DDL you can read in review.
{{< /item >}}

{{< item "Do I still need dbmate or pgroll?" >}}
Yes. Yeti generates the schema and the SQL; a runner records what ran. `yeti diff` never connects to the database, applies SQL, or maintains a history table.
{{< /item >}}

{{< item "I use MySQL or SQL Server." >}}
Generation, introspection, types, Zod, formatting, validation, and the editor all work for both. Diff is PostgreSQL and SQLite only for now.
{{< /item >}}

{{< item "I already use Prisma, Drizzle or DBML." >}}
They overlap on schema definition and differ on scope. Prisma and Drizzle bring ORM runtimes and migrations; DBML is aimed at diagrams and markup. Yeti is DDL-first with validation, introspection, diffing, and typed outputs, but no runtime. The full comparison is [in the docs](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md).
{{< /item >}}

{{< item "Does generation lock me in?" >}}
The outputs do not. They are plain SQL, TypeScript, and Zod; commit them and keep them. The `.yeti` file is a DSL, though, and it is where your schema is defined. Leaving means translating it to another source or treating the database and migrations as the truth.
{{< /item >}}

{{< item "What about drift after I generate?" >}}
Generation is not a guarantee. The checks catch drift only when they run: `yeti validate` and `yeti format --check` in CI, `yeti diff` before a migration, and `yeti pull` to compare a deployed database with `.yeti`. If someone changes the database outside the process and nobody pulls, or edits generated SQL by hand, it can still drift. The toolchain makes each check one command and gives each failure a code; it does not watch the database for you.
{{< /item >}}
{{< /accordion >}}

## Where Yeti stops

No tool gets more reliable by outgrowing its scope. Yeti is a schema tool, and it is still pre-1.0.

**It is not:**

- An ORM, query layer, or migration runner. Bring your own query tool and a runner such as dbmate, Flyway, Liquibase, Atlas, or pgroll.
- An application policy engine. `CHECK` constraints enforce column-level rules; authorization, ownership, and business rules stay in your application.
- A security boundary for untrusted input. Schemas and plugins are build-time code. Review generated SQL and use a read-only account for `pull` when you can.

**What is not there yet:**

- Diff is PostgreSQL and SQLite only. SQLite changes that need a table rebuild stop at `DIFF.SQLITE_REBUILD_REQUIRED`, and PostgreSQL enum removals and reordering stop at `DIFF.ENUM_VALUES_CHANGED`.
- Introspection is not lossless. SQLite normalizes types and has no namespaces, enums, or comments to recover; MySQL inline enums get generated names; SQL Server does not reconstruct check-constraint enums, and its computed columns are not expressions.
- Some features are dialect-limited or still missing. Arrays and composite types are PostgreSQL-only. Regex validators are Zod-only on SQLite and SQL Server, and native types are ignored on SQLite. Lifecycle attributes are metadata, not triggers. Typed JSON, access policies, computed fields, functions, foreign-key backing indexes, full partial composition, and a selective module system are on the [roadmap](https://github.com/kiranojhanp/yeti/blob/main/docs/roadmap.md). The syntax and APIs may change before 1.0.

One limit is not a roadmap gap: a generated row schema is never an API contract. Narrow it with `.pick()` and `.omit()`, add the transforms that match the wire format, and enforce it at the boundary. [Let the Fetcher Validate](/writing/let-the-fetcher-validate/) makes the full argument for validating at that boundary.

## What it comes down to

Reliability in the schema layer is not a feature you add at the end. It comes from giving every fact one definition and deriving every copy from it. One `.yeti` file defines the schema. Validation catches contradictions before SQL exists, generators produce deterministic DDL and types, `pull` introspects the live database back into `.yeti`, and `diff` turns changes into reviewed SQL without guessing. The editor and playground use the same file.

Prisma and Drizzle make the schema part of an ORM. DBML makes it documentation. Yeti makes it a source you compile. The output is plain SQL, TypeScript, and Zod, and the architecture stays yours.

[Yeti](https://github.com/kiranojhanp/yeti) is open source under MIT. The [README](https://github.com/kiranojhanp/yeti#readme) has the quick start and command reference, the [docs](https://github.com/kiranojhanp/yeti/blob/main/docs/README.md) have the guides, the [playground](https://www.kojha.com.np/yeti/playground/) lets you load an example in a browser tab, the [VS Code extension](https://marketplace.visualstudio.com/items?itemName=kiranojhanp.yeti) brings it to your editor, and the libraries are published on npm as `@yeti-org/*`.

```bash
npm install -g @yeti-org/cli
```

Write the schema once and export it everywhere. Validate it. Keep migrations in plain SQL. When the database and `.yeti` file disagree, fix whichever one is wrong. The schema has one source; the rest of the application is yours to design. That is the whole discipline.
