---
title: "Stop Letting Your ORM Own the Schema"
date: 2026-11-01
updated: 2026-12-18
draft: false
summary: "Prisma, Drizzle, DBML and ZenStack all want to own your schema. Yeti borrows their syntax and exports plain SQL, TypeScript and Zod instead."
aliases:
  - /writing/let-the-schema-be-the-source/
---

Every application has a database schema. In most codebases, that schema lives in four places. The database runs one copy as SQL. The migrations keep another. The ORM models or schema files hold a third. The TypeScript interfaces and runtime validators hold a fourth.

Rename a column. Now the migration, model, type, validator, query and documentation all have to follow. Miss one and nothing complains at the edit. Make a column nullable and the compiler still expects `string`. So does the validator. The bug waits until a null reaches code that trusted the type. Add an enum value and the API contract may reject it. The mismatch never announces itself up front. It shows up later, in a request, a report or a failed deploy. The change that caused it is already far behind.

The usual response is to bring in a tool for each copy. An ORM generates a client from its own schema. A migration tool generates SQL. A type generator exports interfaces. A validation library sits alongside. These tools are good now. That is exactly the problem. Prisma made the schema file a pleasant place to work. Then it tied that file to Prisma Client. Drizzle made the schema TypeScript for its query builder. ZenStack moved the application's access model into it. DBML made it excellent documentation. Each buys real integration. The price is that the schema belongs to a larger system. The copies are still copies. Now the framework holds the original.

I built [Yeti](https://github.com/kiranojhanp/yeti) around a smaller bet: let the schema be the source. Write it once in a `.yeti` file. Parse it into one typed AST. Validate that AST. Then generate everything else from it: DDL for four databases, plain-SQL migrations, TypeScript interfaces, Zod schemas, editor diagnostics and diagrams. No runtime. No query builder. No migration framework to adopt. Just a schema language and a small ecosystem of packages around it.

That idea runs through everything that follows. I start with schema drift and why it hurts reliability. Then I show Yeti's answer: write once, export everywhere. I show what one real schema produces. Then I cover migrations that stay plain SQL. After that I compare Yeti with Prisma, Drizzle, DBML and ZenStack. Finally I cover what changes in practice, the usual objections, and where Yeti stops. You do not need to know anything about Yeti to follow along.

## Why schema drift is a reliability problem

Reliability usually gets discussed as uptime. For an application, it is also three quieter questions. Does the value your code reads match the value the database stores? Is the migration you reviewed the one that actually ran? Does the type in your editor describe the bytes that arrive?

Drift breaks all three without making a sound. A migration makes `body` optional. The TypeScript interface still says `string`. The bug waits until a template calls `body.trim()` on `null`. A new role lands in the database enum. TypeScript still has the old union. Writes succeed in one place and fail validation in another. A migration adds a column. Nobody updates the schema file. The next generated migration cheerfully proposes dropping it. Tests run against SQLite. Production runs PostgreSQL. The same schema gets written twice because each dialect wants different DDL.

The lesson keeps coming back: agreement by hand does not scale. Types, migrations and validators agree only when they start from the same schema. Stop maintaining separate definitions. Derive them all from one source. Then "the schema changed" has a single meaning. Every artifact moves with it. A mismatch fails at the first step that sees it, not in production.

That gives three rules for the whole toolchain:

- one root definition per fact
- deterministic, regenerable transformations from that definition
- fail at the boundary of the step that cannot represent or verify it

Yeti is built around them, from the grammar to the CLI.

## Write once, export everywhere

Yeti's whole philosophy fits in four words: write once, export everywhere.

You write the schema once. The toolchain exports everything else that depends on it:

- SQL DDL for PostgreSQL, MySQL, SQLite or SQL Server
- plain migration SQL from the difference between two schema versions
- TypeScript interfaces and Zod schemas
- a JSON AST from the parser, for your own scripts
- editor diagnostics, completion and hover from the language server
- a browser playground and an entity-relationship diagram

Every export reads from the same AST. The parser, generators, differ, type generator, language server and diagram keep no private model. They read the same declarations and the same attributes. Change one column in the `.yeti` file. Every export moves with it. If something cannot move, a check stops you before the change ships.

The exports are ordinary files. You can read the SQL, run it with `psql`, or hand it to a migration runner. You commit the TypeScript and Zod beside your application code. You can inspect the JSON or pipe it into another tool. None of it needs a Yeti package at runtime. None of it stops working if you walk away from Yeti. That is what "export" means here. Not data behind an API. Source files in standard formats. The schema language is the convenience. The exports are what you keep.

## One schema, plain outputs

Exports are easier to see than to describe. A small blog looks like this:

```yeti blog
namespace app:
  entity users:
    id: serial @pk
    email: varchar(255)! @unique @email
    role: role! @default('member')
    created_at: timestamp! @default(now())

  entity posts:
    id: serial @pk
    author_id: integer!
    title: varchar(200)!
    body: text
    published_at: timestamp

  enum role:
    member
    editor
    admin

ref posts.author_id > users.id [onDelete: cascade]
```

A `namespace` groups entities. It becomes a database schema where the engine supports one. An `entity` is a table. A field is a column. The `!` means `NOT NULL`. The `@` attributes carry keys, defaults, validation and documentation. A `ref` declares a relationship and its `ON DELETE` action. The rest of the language covers the DDL you expect from a schema tool: keys, constraints, indexes, enums, views, partials and imports. It also comes with a formatter and semantic validation.

`yeti generate schema.yeti --dialect postgres` turns it into PostgreSQL DDL:

```sql
CREATE SCHEMA IF NOT EXISTS "app";

CREATE TYPE "app"."role" AS ENUM ('member', 'editor', 'admin');

CREATE TABLE "app"."users" (
  "id" SERIAL PRIMARY KEY,
  "email" VARCHAR(255) UNIQUE NOT NULL,
  "role" "app"."role" DEFAULT 'member' NOT NULL,
  "created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT "users_email_email_check" CHECK ("email" ~ '^[^@]+@[^@]+[.][^@]+$')
);

CREATE TABLE "app"."posts" (
  "id" SERIAL PRIMARY KEY,
  "author_id" INTEGER NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "body" TEXT,
  "published_at" TIMESTAMP
);

ALTER TABLE "app"."posts" ADD CONSTRAINT "author_id" FOREIGN KEY ("author_id") REFERENCES "app"."users" ("id") ON DELETE CASCADE;
```

The `@email` attribute produced the `CHECK` on the column. Change `--dialect` and the same file targets MySQL, SQLite or SQL Server. Each dialect handles its own types, quoting, enums and auto-increment syntax. When a dialect cannot represent something, the generator says so. It does not emit SQL that will fail later. Same schema and dialect, same SQL, every time. Apply it with `psql`, your database client, or whichever migration runner you use. Nothing from Yeti ships to production.

SQL is only one export. `yeti types` reads the same AST and exports TypeScript interfaces:

```ts
export type Role = "member" | "editor" | "admin";

export interface Users {
  id: number;
  email: string;
  role: Role;
  created_at: string;
  posts?: Posts[];
}

export interface Posts {
  id: number;
  author_id: number;
  title: string;
  body: string | null;
  published_at: string | null;
  author?: Users;
}
```

With `--zod`, the same attributes become runtime validators:

```ts
import { z } from "zod";

export const Role = z.enum(["member", "editor", "admin"]);

export const Users = z.object({
  id: z.number().int(),
  email: z.string().email(),
  role: Role,
  created_at: z.string(),
});
export type Users = z.infer<typeof Users>;
```

The `@email` attribute carries through to two outputs. SQL gets a `CHECK` on the users table. Zod gets `.email()` on the string. Nullable fields become `T | null`. Enums become unions or `z.enum(...)`. Relationships become optional properties. `json` becomes `unknown`, because the database does not enforce a shape. These are row schemas, not API contracts. Narrow them with `.pick()` and `.omit()`. Validate again at the network boundary.

The same source also reaches the editor. The language server, VS Code extension, Monaco tokens, diagram preview and plugin hooks all sit on the same parser and validator. The schema cannot mean one thing in the editor and another in the build. Validation runs before SQL exists. Its diagnostics are coded and located. They read the same in CI and in your editor.

The [playground](https://www.kojha.com.np/yeti/playground/) shows the whole loop in one browser tab. Load the Minimal, Blog, Shop, SaaS, Analytics, Indexes or Kitchen sink example. Flip the output between SQL, AST, TS and Zod. Flip the dialect between PostgreSQL, MySQL, SQLite and SQL Server.

Generation is not the whole story. The schema also has to stay honest about the database it describes. `yeti pull` reads an existing database back into the same schema. You can check the file against what is actually deployed. `yeti diff` proposes migration SQL. It refuses to guess renames or destructive changes. Database limits turn into diagnostics instead of broken migrations. The SQL is the deliverable. What happens next belongs to a migration tool.

## Migrations stay plain SQL

A schema tool should produce SQL. It should not become the thing that runs it. Keep migrations as plain SQL files, applied by a small dedicated tool. The migration history is the most long-lived part of the system. Plain SQL keeps it readable by every database tool and every new engineer. The runner stays a choice, not a commitment.

[dbmate](https://github.com/amacneil/dbmate) is a good default. One framework-agnostic binary covers PostgreSQL, MySQL, SQLite and others. Migrations are timestamped `.sql` files in `db/migrations`. dbmate records applied versions in a `schema_migrations` table. It can also keep a `db/schema.sql` dump current in git. A migration is plain SQL with two markers:

```sql
-- migrate:up
ALTER TABLE "app"."posts" ADD COLUMN "summary" VARCHAR(280);

-- migrate:down
ALTER TABLE "app"."posts" DROP COLUMN "summary";
```

The `up` statement is exactly what `yeti diff` prints for a new nullable `summary` column on posts. Generate the change. Drop it into the migration file. Then run dbmate:

```bash
dbmate new add_post_summary
yeti diff schema.yeti next.yeti
# put the ALTER TABLE under -- migrate:up and the reverse under -- migrate:down
dbmate up
```

For an initial schema, `yeti generate schema.yeti --dialect postgres` produces the DDL for the first migration. The down section is yours to write. dbmate needs both markers. Only you know whether a change can be reversed safely. If it cannot, say so in the file. Do not invent a rollback that only looks like one.

If your team already runs a migration tool, keep it. [Flyway](https://github.com/flyway/flyway) applies versioned SQL migrations and tracks what ran. [Liquibase](https://github.com/liquibase/liquibase) manages schema changes as changesets. Those changesets can contain SQL. Both can apply SQL produced by `yeti diff`. The rules carry over. The statements stay SQL. The runner owns history.

Plain SQL has a limit. A direct `ALTER TABLE` is not always safe on a live database. Adding a column is fine. Changing a column's type is harder. So is adding a constraint. Old and new versions of the application are both serving traffic.

[pgroll](https://github.com/xataio/pgroll), from Xata, exists for exactly that problem on PostgreSQL. It performs expand/contract migrations. Old and new schema versions live side by side through views. Both sets of clients keep working while data is backfilled. Once old clients drain, the change can be completed. Before then, it can be rolled back. pgroll's own migration files are YAML or JSON, not SQL. They describe operations such as `create_table`, `add_column`, `alter_column` and `create_index`. Plain SQL is not a dead end, though. [`pgroll convert`](https://pgroll.com/docs/latest/cli/convert) reads a SQL migration file. It writes a pgroll-friendly YAML migration, or JSON with `--json`:

```bash
pgroll convert migrations/002_add_summary.sql
```

You still fill in the generated `up` and `down` bodies by hand. pgroll cannot infer them. For a raw-SQL escape hatch inside a pgroll migration, there is a `sql` operation. Its documentation warns that raw SQL cannot give you pgroll's zero-downtime guarantees. Use the typed operations when those guarantees matter.

The split is deliberate. Yeti describes the target schema. It produces the SQL to reach it. dbmate, Flyway, Liquibase or your existing runner applies the straightforward migrations. pgroll handles changes that need more than one live schema version. The migration tool owns execution, history and risk. Yeti owns the schema and the diff.

## It gives you syntax, not an architecture

The same restraint shows up in the language itself. The syntax is deliberately familiar. If you have used Prisma's schema file or DBML, a `.yeti` file will look like home. It has namespaces, entities, fields, attributes, defaults, enums and relations. It also has editor completion and a formatter. That familiarity is the point. A schema language should be pleasant to write and easy to review.

Yeti borrows the ergonomics. It leaves behind the assumption that a schema tool should own your application. No generated client. No query API. No runtime. No migration engine. No required project layout. The output is SQL, TypeScript and Zod. The architecture around it stays yours.

That is what I mean by developer-friendly. It should leave you with more freedom than you started with. Not a framework you never asked for. A tool that is hard to leave is not a feature. It is a liability.

Put it beside the tools people already use. The distinction gets sharper. The useful question is not whose schema syntax is nicest. It is what each tool wants to own.

| Tool | What the schema is for | What ships in your app | What it decides |
| --- | --- | --- | --- |
| **Prisma** | A schema that generates Prisma Client, with Prisma Migrate alongside | Prisma Client runtime | Schema syntax, client API, migration workflow |
| **Drizzle** | TypeScript table definitions for its query builder and migration kit | `drizzle-orm` runtime | The schema is application code; query API |
| **DBML** | Markup for documentation, diagrams and export | Nothing | A documentation model; the DDL workflow lives elsewhere |
| **ZenStack** | A Prisma schema extended with access policies, auth and plugins | ZenStack and Prisma runtimes | The application access model |
| **Yeti** | A schema source that compiles to SQL, types and validators | Nothing | The schema layer only |

**Prisma** deserves credit for showing that a schema file could be a pleasure to read and edit. Yeti borrows the lesson but changes the destination. Prisma's schema produces a client. That is a fine deal if you want Prisma Client, its query API and its migration workflow. Write SQL through another helper, though. Then you maintain a schema for Prisma. You also need a second path for the queries that matter. Prisma is a coherent all-in choice. It is not a layer you lift out.

**Drizzle** goes the other way. The schema is TypeScript. The types come from it. Inside a TypeScript codebase committed to its query builder, that is a strong fit. It also ties the schema to that runtime. Switching databases means rewriting table definitions. Another language has no schema to read.

**DBML** is the closest in spirit. It is clean, ORM-free markup with good diagram and documentation support. There is no runtime to adopt. But it is documentation-first. No schema diff. No TypeScript or Zod generation. No schema-aware language server in the box. The rest of the DDL workflow has to be assembled from other tools.

**ZenStack** takes Prisma's schema and pushes deeper into the application. It adds access policies, authentication, validation and plugins. If writing authorization policy inside the schema appeals to you, that is powerful. It is the opposite direction from Yeti. Yeti keeps the schema a description of the database. Authorization stays in the application.

None of these is a bad trade. Each buys integration by widening its scope. The argument here is narrower: pick a tool for the schema layer without picking the rest of your stack by accident. Yeti borrows the syntax and returns plain SQL, TypeScript and Zod. The query layer, the migration runner and the framework stay your call. The [source comparison](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md) goes deeper feature by feature.

## What changes in practice

The daily workflow is where the difference shows up. It is short:

```bash
# new schema
yeti validate schema.yeti
yeti generate schema.yeti --dialect postgres -o 001_init.sql
yeti types schema.yeti --zod -o schemas.ts

# existing database
yeti pull --dialect postgres --url "$DATABASE_URL" --schema app -o schema.yeti

# a change
yeti diff schema.yeti next.yeti   # hand the SQL to your migration runner
```

In CI, three commands do the checking: `yeti validate`, `yeti format --check` and `yeti diff`. All three exit with code `3` when they find something. That could be an invalid schema, formatting drift, or a destructive migration that needs a human decision. Fail the job on any non-zero exit.

The difference from keeping several copies is easiest to see side by side:

| | Several copies | One `.yeti` schema |
| --- | --- | --- |
| Where the schema lives | database catalog, migrations, ORM models, types, validators | one file in the repository |
| Changing a column | edit every copy and hope | edit once, validate, regenerate |
| TypeScript types | hand-written or generated from an ORM | generated from the same AST |
| Runtime validation | written separately | Zod generated from the same schema |
| Migration SQL | framework-generated or hand-written | `yeti diff`, with explicit renames and destructive gating |
| Feedback | runtime or CI | editor, `validate`, `format --check`, `diff` |
| Starting from an existing database | rewrite by hand | `yeti pull` |

You do not have to adopt all of it at once. Use `yeti generate` for DDL and keep your current types. Use `yeti pull` only to see what the database you inherited really contains. Use `yeti types` for types and Zod without generating SQL at all. The libraries are published separately under the `@yeti-org` scope. The CLI is just a thin composition of them.

## The objections

A few questions come up again and again:

{{< accordion "exclusive" >}}
{{< item "Isn’t this just another ORM?" >}}
No. Yeti has no runtime. It never talks to your database at query time. It generates SQL, TypeScript and Zod source. Want a query helper? Use one alongside it. Want an ORM's runtime features? Use an ORM. Yeti replaces the schema layer, not the runtime.
{{< /item >}}

{{< item "My database is already the source of truth." >}}
Keep it that way. Run `yeti pull` to capture the database in a `.yeti` file. Commit it. Generate types and Zod from it. Or skip the file. Use [Kanel](https://github.com/kristiandupont/kanel) plus Zod, as described in [the PgBuddy post](/writing/you-probably-dont-need-an-orm-in-2026/). The rule is one source, not one direction. Schema-first pays off when you want to review schema changes in a pull request. It also helps when you generate DDL for a new database or target more than one dialect. Database-first pays off when the live database is the only authority you trust.
{{< /item >}}

{{< item "Why not just write SQL by hand?" >}}
For three tables and a stable schema, absolutely. Beyond that, the repetition lives in keys, constraints, enums, indexes and dialect differences. The errors live in the hand-typed copy. Yeti still leaves room for raw SQL where it belongs. That includes `@check`, `view` bodies with `sql('...')`, expression and partial indexes, and plugin generate hooks. The generated SQL is ordinary DDL you can read in review.
{{< /item >}}

{{< item "Do I still need dbmate or pgroll?" >}}
Yes. Yeti generates the schema and the SQL. dbmate, Flyway, Liquibase, pgroll or another runner applies it. That runner records what happened. `yeti diff` deliberately does not connect to a database. It does not apply SQL or maintain a history table.
{{< /item >}}

{{< item "I use MySQL or SQL Server." >}}
Generation, introspection, types, Zod, formatting, validation and the editor all work for both. Diff does not yet. If your workflow depends on generated migrations on those dialects, wait or pair Yeti with a migration tool. For schema authoring and typing, it is usable today.
{{< /item >}}

{{< item "I already use Prisma, Drizzle or DBML." >}}
The comparison is [in the docs](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md). The honest summary is that they overlap on schema definition and differ on scope. Prisma and Drizzle bring ORM runtimes and migrations. DBML is aimed at diagrams and database markup. Yeti is a DDL-first schema language. It has validation, introspection, diffing, TypeScript and Zod output, an LSP and plugins. It has no runtime. If you need an ORM's query API, policies or typed JSON, Yeti does not claim those. If you want one schema to drive plain SQL, types and validators across dialects, that is exactly its scope. Diffs are included where supported.
{{< /item >}}

{{< item "Does generation lock me in?" >}}
No. The outputs are plain SQL, TypeScript and Zod. You commit them. The libraries are published separately, so you can use one piece without the CLI. If you stop using Yeti, the migrations, types and validators remain.
{{< /item >}}

{{< item "What about drift after I generate?" >}}
Generating once is not a guarantee. You still validate in CI. You still format with `--check`. You still diff before applying migrations. Pull when the database might have changed outside your process. The toolchain makes each check one command and gives each failure a code. It does not watch your database for you.
{{< /item >}}
{{< /accordion >}}

## Where Yeti stops

No tool gets more reliable by outgrowing its scope. Yeti is a schema tool. It is still pre-1.0.

What it does not do:

- **It is not an ORM, a query layer or a migration runner.** There is no runtime, generated client, query builder or identity map. You write SQL or use whatever runtime you prefer. dbmate, Flyway, Liquibase, Atlas, pgroll or another runner applies migrations and tracks history.
- **It does not enforce application rules.** Database `CHECK` constraints protect shape and some domain values. Authorization, ownership, business rules and access policies stay in the application.
- **It assumes trusted inputs.** Schemas, plugins and connection strings are build-time input. Review generated SQL. Load only plugins you trust. Use a read-only account for `yeti pull` when you can.

What is not there yet:

- **Diff is PostgreSQL and SQLite only.** MySQL and SQL Server can generate and introspect. They cannot diff yet. SQLite changes that need a table rebuild stop at `DIFF.SQLITE_REBUILD_REQUIRED`. PostgreSQL enum removals and reordering stop at `DIFF.ENUM_VALUES_CHANGED`.
- **Introspection is not lossless.** SQLite normalizes types. It also has no namespaces, enums or comments to recover. MySQL inline enums get generated names. SQL Server does not reconstruct check-constraint enums. Its computed columns are not expressions. Read a pulled schema before treating it as the source of truth.
- **Some features are dialect-limited or still missing.** Arrays and composite types are PostgreSQL-only. Regex validators are Zod-only on SQLite and SQL Server. Native types are ignored on SQLite. They are not introspected yet. Lifecycle attributes are metadata. They are not automatic triggers. Typed JSON, access policies, computed fields, functions, foreign-key backing indexes, full partial composition and a selective module system are on the [roadmap](https://github.com/kiranojhanp/yeti/blob/main/docs/roadmap.md). The syntax and APIs may change before 1.0.

One limit is not a roadmap gap: a generated row schema is not an API contract. Narrow it with `.pick()` and `.omit()`. Add the transforms that match the wire format. Enforce it at the boundary. [Let the Fetcher Validate](/writing/let-the-fetcher-validate/) makes the full argument for validating at that boundary.

## What it comes down to

Reliability in the schema layer is not a feature you bolt on at the end. It is what you get when a fact has one home. Every derived copy comes from that home. One `.yeti` file owns the schema. A typed AST carries it through the pipeline. Validation catches contradictions before SQL exists. Generators produce deterministic DDL and types. Introspection pulls the real database back into the same shape. Diff turns a change into reviewed migration SQL. It refuses to guess. The language server and playground put the same rules in your editor. Plugins make project-specific policy an explicit step in the build.

That is what an ecosystem for building applications reliably should look like: write once, export everywhere. Prisma and Drizzle make the schema part of an ORM. DBML makes it documentation. Yeti makes it a source you compile. The output is plain SQL, TypeScript and Zod. The architecture stays yours.

[Yeti](https://github.com/kiranojhanp/yeti) is open source under MIT. The [README](https://github.com/kiranojhanp/yeti#readme) has the quick start and command reference. The [docs](https://github.com/kiranojhanp/yeti/blob/main/docs/README.md) have the guides. The [playground](https://www.kojha.com.np/yeti/playground/) lets you load an example. Flip between SQL, AST, TypeScript and Zod for all four dialects in a browser tab. The [VS Code extension](https://marketplace.visualstudio.com/items?itemName=kiranojhanp.yeti) brings it into the editor. The libraries are published on npm as `@yeti-org/*`.

```bash
npm install -g @yeti-org/cli
```

Write the schema once and export it everywhere: SQL, types, validators, editor tooling. Validate it. Keep migrations in plain SQL. Diff the next change. Regenerate whatever depends on it. When the database disagrees, fix the side that broke the schema. When the schema changes, regenerate. The schema has one source. The rest of the application is yours to design. That is the whole discipline.
