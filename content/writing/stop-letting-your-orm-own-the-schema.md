---
title: "Stop Letting Your ORM Own the Schema"
date: 2026-11-01
draft: false
summary: "Prisma, Drizzle, DBML and ZenStack all want to own your schema. Yeti borrows their syntax and exports plain SQL, TypeScript and Zod instead."
aliases:
  - /writing/let-the-schema-be-the-source/
---

Every application has a database schema. In most codebases it exists in at least four places: the SQL the database actually runs, the migrations that got it there, the ORM models or schema files checked into the repository, and the TypeScript interfaces and runtime validators the application imports. None of those is wrong on its own. They are copies, and copies drift.

Rename a column and the migration, model, type, validator, query and documentation each have to follow. Make a column nullable and the compiler still accepts `string`, the validator still says something else, and the database finds out when a write arrives. Add an enum value and the API contract may reject it. The mismatch never announces itself at the edit. It shows up later, in a request, a report or a failed deploy, far from the change that caused it.

The usual response is another layer. An ORM generates a client from its own schema. A migration tool generates SQL. A type generator exports interfaces. A validation library gets configured alongside. The modern versions of this are good, which is the problem. Prisma made the schema file a pleasant place to work, then tied it to Prisma Client. Drizzle made it TypeScript for its query builder. ZenStack put the application's access model inside it. DBML made it excellent documentation. Each buys real integration by making the schema the property of a larger system. The copies are still copies; now the framework holds the original.

I built [Yeti](https://github.com/kiranojhanp/yeti) around a smaller idea. Let the schema be the source. Write it once in a `.yeti` file, parse it into one typed AST, validate that AST, and generate everything else from it: DDL for four databases, plain-SQL migrations, TypeScript interfaces, Zod schemas, editor diagnostics and diagrams. No runtime, no query builder, no migration framework to adopt. A schema language and an ecosystem of small packages around it.

That idea is the thread running through what follows. I'll start with why schema drift is a reliability problem. Then I'll present Yeti and its philosophy of write once, export everywhere, show what one schema actually produces, and explain how migrations stay plain SQL. After that I'll compare it with Prisma, Drizzle, DBML and ZenStack, then finish with what changes in practice, the objections, and where Yeti stops. You do not need to know anything about Yeti to follow along.

## Why schema drift is a reliability problem

Reliability is usually discussed as uptime. For an application, it is also whether the value your code reads is the value the database stores, whether the migration you reviewed is the one that ran, and whether the type in your editor describes the bytes that arrive.

Schema drift fails all three, quietly. A migration makes `body` optional while the TypeScript interface still says `string`; the bug appears when a template calls `body.trim()` on `null`. A new role is added to the database enum and TypeScript still has the old union; the write succeeds in one place and fails validation in another. Someone renames a table directly in production and the next generated migration proposes dropping the old one. A test suite runs against SQLite while production runs PostgreSQL, and one schema is written twice because each database needs different DDL.

The lesson I keep landing on is that agreement by hand does not scale. Types, migrations and validators only describe the same application when they describe the same schema. The most reliable way to make them agree is to stop maintaining separate definitions and derive all of them from one source. Then "the schema changed" has one meaning, every artifact moves with it, and a mismatch fails at the first step that sees it instead of in production.

That gives three rules for the whole toolchain:

- one root definition per fact
- deterministic, regenerable transformations from that definition
- fail at the boundary of the step that cannot represent or verify it

Yeti is built around those rules, from the grammar to the CLI.

## Write once, export everywhere

The philosophy behind Yeti fits in four words: write once, export everywhere.

You write the schema once. The toolchain exports everything else that depends on it:

- SQL DDL for PostgreSQL, MySQL, SQLite or SQL Server
- plain migration SQL from the difference between two schema versions
- TypeScript interfaces and Zod schemas
- a JSON AST from the parser, for your own scripts
- editor diagnostics, completion and hover from the language server
- a browser playground and an entity-relationship diagram

Every export comes from the same AST. The parser, generators, differ, type generator, language server and diagram do not keep private models of what your schema means; they read the same declarations and the same attributes. Change one column in the `.yeti` file and every export moves with it, or a check tells you before the change ships.

The exports are ordinary files. SQL you can read and run with `psql` or hand to a migration runner. TypeScript and Zod you commit next to your application code. JSON you can inspect or pipe into another tool. None of them needs a Yeti package at runtime, and none of them stops working if you stop using Yeti. That is what "export" means here: not data behind an API, but source files in standard formats. The schema language is the convenience; the exports are what you keep.

## One schema, plain outputs

Here is the schema for a small blog:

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

A `namespace` groups entities and becomes a database schema where the engine has them. An `entity` is a table. A field is a column, `!` means `NOT NULL`, and the `@` attributes carry keys, defaults, validation and documentation. The `ref` declares a relationship and its `ON DELETE` action. The rest of the language covers the DDL you would expect from a schema tool — keys, constraints, indexes, enums, views, partials and imports — with a formatter and semantic validation.

`yeti generate schema.yeti --dialect postgres` turns it into PostgreSQL DDL. This block is generated from the schema by Yeti:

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

The `@email` attribute produced the `CHECK` alongside the column. Change `--dialect` and the same file targets MySQL, SQLite or SQL Server, with each dialect handling its own types, quoting, enums and auto-increment syntax. When a dialect cannot represent something, the generator says so instead of emitting SQL that fails later. The output is deterministic: same schema and dialect, same SQL. Apply it with `psql`, your database client or the migration runner you choose; nothing from Yeti ships to production.

`yeti types` reads the same AST and exports TypeScript interfaces:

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

The `@email` attribute came through in both places: a SQL `CHECK` on the users table and `.email()` on the Zod string. Nullable fields are `T | null`, enums become unions or `z.enum(...)`, relationships are optional properties, and `json` is `unknown` because the database does not enforce a shape. These are row schemas, not API contracts: narrow them with `.pick()` and `.omit()`, and validate again at the network boundary.

The same source reaches the editor. The language server, VS Code extension, Monaco tokens, diagram preview and plugin hooks all read the same parser and validator, so a schema cannot mean one thing in the editor and another in the build. Validation runs before SQL exists, with coded, located diagnostics that work the same in CI and the editor.

The [playground](https://www.kojha.com.np/yeti/playground/) shows the whole loop in a browser tab. Load the Minimal, Blog, Shop, SaaS, Analytics, Indexes or Kitchen sink example, switch the output between SQL, AST, TS and Zod, and switch the dialect between PostgreSQL, MySQL, SQLite and SQL Server.

What keeps the file honest is the same refusal to fake agreement. `yeti pull` reads an existing database back into the same schema, so the file can be checked against what is actually deployed. `yeti diff` proposes migration SQL and refuses to guess renames or destructive changes; database limits become diagnostics instead of broken migrations. The SQL is the deliverable; what happens next belongs to a migration tool.

## Migrations stay plain SQL

A schema tool should produce SQL, not become the thing that runs it. Keeping migrations as plain SQL files, applied by a small dedicated tool, leaves the long-lived part of the system — the migration history — in a format every database tool and every new engineer can read. It also keeps the runner a choice rather than a commitment.

[dbmate](https://github.com/amacneil/dbmate) is a good default. It is a single framework-agnostic binary for PostgreSQL, MySQL, SQLite and other databases. Migrations are timestamped `.sql` files in `db/migrations`; dbmate records applied versions in a `schema_migrations` table and can keep a `db/schema.sql` dump current in git. A migration file is plain SQL with two markers:

```sql
-- migrate:up
ALTER TABLE "app"."posts" ADD COLUMN "summary" VARCHAR(280);

-- migrate:down
ALTER TABLE "app"."posts" DROP COLUMN "summary";
```

The `up` statement is exactly what `yeti diff` prints when a nullable `summary` column is added to the posts table. Generate the change, put it in the migration file, and let dbmate apply it:

```bash
dbmate new add_post_summary
yeti diff schema.yeti next.yeti
# put the ALTER TABLE under -- migrate:up and the reverse under -- migrate:down
dbmate up
```

For an initial schema, `yeti generate schema.yeti --dialect postgres` produces the DDL that goes in the first migration. The down section is yours to write; dbmate needs both markers, but only you know whether a change can be reversed safely. If it cannot, say so in the file instead of pretending a working rollback exists.

If your team already uses a migration tool, keep it. [Flyway](https://github.com/flyway/flyway) runs versioned SQL migrations and tracks applied changes. [Liquibase](https://github.com/liquibase/liquibase) manages schema changes as changesets, including SQL changesets. Both can apply SQL that `yeti diff` produces. The rules from dbmate carry over: the statements stay SQL and the runner owns history.

Plain SQL has a limit. A direct `ALTER TABLE` is not always safe against a live database. Adding a column is fine. Changing a column's type or adding a constraint while old and new versions of the application are both running is a different problem.

[pgroll](https://github.com/xataio/pgroll), from Xata, is built for that problem on PostgreSQL. It performs expand/contract migrations: old and new schema versions live side by side through views, both sets of clients keep working while data is backfilled, and the change can be completed once old clients drain or rolled back before then. pgroll's migration files are YAML (or JSON) rather than SQL, describing operations such as `create_table`, `add_column`, `alter_column` and `create_index`. That is not a dead end for plain SQL: [`pgroll convert`](https://pgroll.com/docs/latest/cli/convert) reads a SQL migration file and writes a pgroll-friendly YAML migration (or JSON with `--json`):

```bash
pgroll convert migrations/002_add_summary.sql
```

Any `up` and `down` migrations it generates still have to be filled in by hand because pgroll cannot infer them. For a raw-SQL escape hatch inside a pgroll migration, pgroll also has a `sql` operation with `up` and `down`; its documentation warns that raw SQL cannot give you pgroll's zero-downtime guarantees, so use the typed operations when those guarantees matter.

So the split is deliberate. Yeti describes the target schema and produces the SQL to reach it. dbmate, Flyway, Liquibase or your existing runner applies straightforward migrations; pgroll handles changes that need more than one live schema version. The migration tool owns execution, history and risk; Yeti owns the schema and the diff.

## It gives you syntax, not an architecture

The syntax is deliberately familiar. If you have used Prisma's schema file or DBML, the shape of a `.yeti` file will feel known: namespaces, entities, fields, attributes, defaults, enums, relations, editor completion and a formatter. That familiarity is a feature. A schema language should be pleasant to write and easy to review.

What Yeti borrows is the ergonomics. What it leaves behind is the assumption that a schema tool should also own your application. There is no generated client, no query API, no runtime, no migration engine and no required project layout. The output is SQL, TypeScript and Zod, and the architecture around it stays yours.

That is what I mean when I say Yeti does not hold you hostage for the sake of developer-friendly syntax. A tool that is hard to leave is not a feature; it is a liability. Good developer experience should give you more freedom than you had before, not a framework you did not ask for.

This is easiest to see next to the tools people already use. The useful question is not whose schema syntax is nicest; it is what each tool wants to own.

| Tool | What the schema is for | What ships in your app | What it decides |
| --- | --- | --- | --- |
| **Prisma** | A schema that generates Prisma Client, with Prisma Migrate alongside | Prisma Client runtime | Schema syntax, client API, migration workflow |
| **Drizzle** | TypeScript table definitions for its query builder and migration kit | `drizzle-orm` runtime | The schema is application code; query API |
| **DBML** | Markup for documentation, diagrams and export | Nothing | A documentation model; the DDL workflow lives elsewhere |
| **ZenStack** | A Prisma schema extended with access policies, auth and plugins | ZenStack and Prisma runtimes | The application access model |
| **Yeti** | A schema source that compiles to SQL, types and validators | Nothing | The schema layer only |

**Prisma** deserves credit for proving a schema file could be pleasant to read and edit. Yeti borrows that lesson; the difference is where the schema goes. Prisma's schema produces a client. That is a fine deal if you want Prisma Client, its query API and its migration workflow. If you write SQL through another helper, you end up with a schema for Prisma and a second path for the queries that matter. It is a coherent all-in choice, not a layer you lift out.

**Drizzle** goes the other way: the schema is TypeScript, and its types come from TypeScript. Inside a TypeScript codebase committed to its query builder, that is a strong fit. It also makes the schema application code tied to that runtime; switching database means rewriting table definitions, and another language has no schema to read.

**DBML** is the closest in spirit. Clean, ORM-free markup with good diagram and documentation features, and it asks for no runtime. But it is documentation-first: no schema diff, no TypeScript or Zod generation and no schema-aware language server in the box, so the rest of the DDL workflow is assembled from other tools.

**ZenStack** takes Prisma's schema and pushes further into the application: access policies, authentication, validation, plugins. If you want policy written in the schema, that is powerful. It is the opposite direction from Yeti, which keeps the schema a description of the database and leaves authorization to the application.

None of these are bad trades; each buys integration with scope. The argument here is narrower: pick a tool for the schema layer without also picking the rest of your stack by accident. Yeti borrows the syntax and returns plain SQL, TypeScript and Zod. You still choose the query layer, the migration runner and the framework. The [source comparison](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md) goes deeper feature by feature.

## What changes in practice

The day-to-day workflow is short:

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

In CI, `yeti validate`, `yeti format --check` and `yeti diff` all fail with exit code `3` on findings: invalid schema, formatting drift, or a destructive migration that someone needs to look at. Fail the job on any non-zero exit code.

| | Several copies | One `.yeti` schema |
| --- | --- | --- |
| Where the schema lives | database catalog, migrations, ORM models, types, validators | one file in the repository |
| Changing a column | edit every copy and hope | edit once, validate, regenerate |
| TypeScript types | hand-written or generated from an ORM | generated from the same AST |
| Runtime validation | written separately | Zod generated from the same schema |
| Migration SQL | framework-generated or hand-written | `yeti diff`, with explicit renames and destructive gating |
| Feedback | runtime or CI | editor, `validate`, `format --check`, `diff` |
| Starting from an existing database | rewrite by hand | `yeti pull` |

You do not have to adopt all of it at once. Use `yeti generate` for DDL and keep your current types. Use `yeti pull` only to see what your inherited database really contains. Use `yeti types` for types and Zod without generating SQL at all. The libraries are published separately under the `@yeti-org` scope, and the CLI is a thin composition of them.

## The objections

{{< accordion "exclusive" >}}
{{< item "Isn’t this just another ORM?" >}}
No. Yeti has no runtime and does not talk to your database at query time. It generates SQL and TypeScript/Zod source. If you want a query helper, use one with it; if you want an ORM's runtime features, use an ORM. Yeti replaces the schema layer, not the runtime.
{{< /item >}}

{{< item "My database is already the source of truth." >}}
Keep it that way. Run `yeti pull` to capture the database in a `.yeti` file, commit it, and generate types and Zod from it. Or skip the file and use [Kanel](https://github.com/kristiandupont/kanel) plus Zod as described in [the PgBuddy post](/writing/you-probably-dont-need-an-orm-in-2026/). The rule is one source, not a particular direction. Schema-first pays off when you want to review schema changes in a pull request, generate DDL for a new database, or target more than one dialect; database-first pays off when the live database is the only authority you trust.
{{< /item >}}

{{< item "Why not just write SQL by hand?" >}}
For three tables and a stable schema, do. For anything larger, the repetition is in keys, constraints, enums, indexes and dialect differences, and the error is in the hand-typed copy. Yeti still lets you put raw SQL where it belongs: `@check`, `view` bodies with `sql('...')`, expression and partial indexes, and plugin generate hooks. The generated SQL is ordinary DDL you can read in review.
{{< /item >}}

{{< item "Do I still need dbmate or pgroll?" >}}
Yes. Yeti generates the schema and the SQL; dbmate, Flyway, Liquibase, pgroll or another runner applies it and records what happened. `yeti diff` deliberately does not connect to a database, apply SQL or maintain a history table.
{{< /item >}}

{{< item "I use MySQL or SQL Server." >}}
Generate, pull, types, Zod, formatting, validation and the editor work for both. Diff does not yet. If your workflow depends on generated migrations on those dialects, wait or pair Yeti with a migration tool; for schema authoring and typing, it is usable today.
{{< /item >}}

{{< item "I already use Prisma, Drizzle or DBML." >}}
The comparison is [in the docs](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md), and the honest summary is that they overlap on schema definition and differ on scope. Prisma and Drizzle bring ORM runtimes and migrations; DBML is aimed at diagrams and database markup; Yeti is a DDL-first schema language with validation, introspection, diffing, TypeScript/Zod output, an LSP and plugins, and no runtime. If you need an ORM's query API, policies or typed JSON, Yeti does not claim those. If you want one schema to drive plain SQL, types and validators across dialects, with diffs where supported, that is exactly its scope.
{{< /item >}}

{{< item "Does generation lock me in?" >}}
No. The outputs are plain SQL, TypeScript and Zod that you commit. The libraries are published separately, so you can use one piece without the CLI, and if you stop using Yeti the migrations, types and validators remain.
{{< /item >}}

{{< item "What about drift after I generate?" >}}
Generating once is not a guarantee. You still validate in CI, format with `--check`, diff before applying migrations, and pull when the database might have changed outside your process. The toolchain makes each check one command and gives each failure a code; it does not watch your database for you.
{{< /item >}}
{{< /accordion >}}

## Where Yeti stops

No tool is reliable by being bigger than its scope. Yeti is a schema tool, and it is still pre-1.0.

What it does not do:

- **It is not an ORM, a query layer or a migration runner.** There is no runtime, generated client, query builder or identity map. You write SQL or use whatever runtime you prefer, and dbmate, Flyway, Liquibase, Atlas, pgroll or another runner applies migrations and tracks history.
- **It does not enforce application rules.** Database `CHECK` constraints protect shape and some domain values. Authorization, ownership, business rules and access policies stay in the application.
- **It assumes trusted inputs.** Schemas, plugins and connection strings are build-time input. Review generated SQL, load only plugins you trust and use a read-only account for `yeti pull` when you can.

What is not there yet:

- **Diff is PostgreSQL and SQLite only.** MySQL and SQL Server can generate and introspect, but not diff yet. SQLite changes that need a table rebuild stop at `DIFF.SQLITE_REBUILD_REQUIRED`; PostgreSQL enum removals and reordering stop at `DIFF.ENUM_VALUES_CHANGED`.
- **Introspection is not lossless.** SQLite normalizes types and has no namespaces, enums or comments to recover; MySQL inline enums get generated names; SQL Server does not reconstruct check-constraint enums, and computed columns are not expressions. Read a pulled schema before treating it as the source of truth.
- **Some features are dialect-limited or still missing.** Arrays and composite types are PostgreSQL-only; regex validators are Zod-only on SQLite and SQL Server; native types are ignored on SQLite and not introspected yet. Lifecycle attributes are metadata, not automatic triggers. Typed JSON, access policies, computed fields, functions, foreign-key backing indexes, full partial composition and a selective module system are on the [roadmap](https://github.com/kiranojhanp/yeti/blob/main/docs/roadmap.md), and the syntax and APIs may change before 1.0.

One limit is not a roadmap gap: a generated row schema is not an API contract. Narrow it with `.pick()` and `.omit()`, add the transforms that match the wire format, and enforce it at the boundary. [Let the Fetcher Validate](/writing/let-the-fetcher-validate/) is the full argument for that half.

## What it comes down to

Reliability in the schema layer is not a feature you add at the end. It is what you get when a fact has one home and every derived copy comes from it. One `.yeti` file owns the schema. A typed AST carries it through the pipeline. Validation catches contradictions before SQL exists. Generators produce deterministic DDL and types; introspection brings the real database back into the same shape; diff turns a change into reviewed migration SQL and refuses to guess; the language server and playground put the same rules in the editor; plugins make project-specific policy an explicit step in the build.

That is what I mean by an ecosystem for building applications reliably: write once, export everywhere. Prisma and Drizzle make the schema part of an ORM; DBML makes it documentation; Yeti makes it a source you compile. The output is plain SQL, TypeScript and Zod, and the architecture stays yours.

[Yeti](https://github.com/kiranojhanp/yeti) is open source under MIT. The [README](https://github.com/kiranojhanp/yeti#readme) has the quick start and command reference; the [docs](https://github.com/kiranojhanp/yeti/blob/main/docs/README.md) have the guides. The [playground](https://www.kojha.com.np/yeti/playground/) lets you load an example and flip between SQL, AST, TypeScript and Zod for all four dialects in a browser tab, and the [VS Code extension](https://marketplace.visualstudio.com/items?itemName=kiranojhanp.yeti) brings it into the editor. The libraries are published on npm as `@yeti-org/*`.

```bash
npm install -g @yeti-org/cli
```

Write the schema once and export it everywhere: SQL, types, validators, editor tooling. Validate it, keep migrations in plain SQL, diff the next change, regenerate what depends on it. When the database disagrees, fix the side that broke the schema; when the schema changes, regenerate. The schema has one source; the rest of the application is yours to design. That is the whole discipline.
