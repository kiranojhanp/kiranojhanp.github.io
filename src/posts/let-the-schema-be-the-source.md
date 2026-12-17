---
title: "Let the Schema Be the Source"
date: 2026-12-18
draft: false
summary: "Schema tools got the syntax right and then attached a runtime. Prisma, Drizzle, DBML and ZenStack each build a world around the schema; Yeti borrows the ergonomics and exports plain SQL, TypeScript and Zod instead. Write once, export everywhere: a file you own, not a framework that owns your application."
---

Every application has a database schema. In most codebases it exists in at least four places: the SQL the database actually runs, the migrations that got it there, the ORM models or schema files checked into the repository, and the TypeScript interfaces and runtime validators the application imports. None of those is wrong on its own. They are copies, and copies drift.

Rename a column and the migration, model, type, validator, query and documentation each have to follow. Make a column nullable and the compiler still accepts `string`, the validator still says something else, and the database finds out when a write arrives. Add an enum value and the API contract may reject it. The mismatch never announces itself at the edit. It shows up later, in a request, a report or a failed deploy, far from the change that caused it.

The usual response is another layer. An ORM generates a client from its own schema. A migration tool generates SQL. A type generator exports interfaces. A validation library gets configured alongside. The modern versions of this are good, which is the problem. Prisma made the schema file a pleasant place to work, then tied it to Prisma Client. Drizzle made it TypeScript for its query builder. ZenStack put the application's access model inside it. DBML made it excellent documentation. Each buys real integration by making the schema the property of a larger system. The copies are still copies; now the framework holds the original.

I built [Yeti](https://github.com/kiranojhanp/yeti) around a smaller idea. Let the schema be the source. Write it once in a `.yeti` file, parse it into one typed AST, validate that AST, and generate everything else from it: DDL for four databases, plain-SQL migrations, TypeScript interfaces, Zod schemas, editor diagnostics and diagrams. No runtime, no query builder, no migration framework to adopt. A schema language and an ecosystem of small packages around it.

That idea is the thread running through what follows. I'll start with why schema drift is a reliability problem. Then I'll present Yeti, its philosophy of write once, export everywhere, and how it compares with Prisma, Drizzle, DBML and ZenStack. From there I'll walk through what it generates, the guards that keep it honest, how migrations stay plain SQL, and the editor built on the same core. I'll finish with what changes in practice, the objections, and where Yeti stops. You do not need to know anything about Yeti to follow along.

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

The exports are ordinary files. SQL you can read and run with `psql` or hand to a migration runner. TypeScript and Zod you commit next to your application code. JSON you can inspect or pipe into another tool. None of them needs a Yeti package at runtime, and none of them stops working if you stop using Yeti. That is what "export" means here: not data behind an API, but source files in standard formats. Yeti is at its most useful when the schema has one home and the application around it keeps its freedom.

## One file, one AST

Here is a schema for a small blog:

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

A `namespace` groups entities and becomes a database schema where the engine has them. An `entity` is a table. A field is a column, `!` means `NOT NULL`, and `@pk`, `@unique`, `@default(now())` and `@email` are attributes. The `enum role:` block defines the enum values, and the `ref` line declares a relationship between `posts` and `users`, including its `ON DELETE` action.

If you can read SQL, you can read the schema. Indentation is for people; Yeti is whitespace-insensitive and the formatter applies two spaces per level. Comments with `#` are preserved by the formatter, `///` doc comments become hover text and generated JSDoc, and `@note(...)` becomes SQL comments where the database supports them.

The language covers the parts of a schema that otherwise get retyped from tool to tool:

- **Keys and constraints.** Primary keys, named unique constraints and check constraints, composite keys, defaults, referential actions, and indexes with options for access method, sort order, prefix length, clustering, partial `where` predicates, expression indexes and full-text search.
- **Reuse.** `partial timestamps:` defines a field bundle once and `~timestamps` includes it in any entity. `type email = varchar(255)` names a reusable type; `type address:` declares a PostgreSQL composite type. `view active_users:` declares a read-only view with a raw SQL body.
- **Enums and validation.** An enum becomes a native `CREATE TYPE ... AS ENUM` on PostgreSQL, inline `ENUM(...)` on MySQL, and `TEXT`/`NVARCHAR` plus a `CHECK` on SQLite and SQL Server. `@email`, `@length(8, 64)`, `@gte(0)` and cross-field checks become Zod constraints and, where the dialect can express them, SQL `CHECK` constraints. `@check('total >= 0', name: 'total_positive')` is raw SQL for the database only.
- **Documentation and lifecycle.** `///` doc comments, `@note(...)`, `@map`, `@updated_at`, `@on_create(uuid())` and `@on_update(now())` carry documentation and ownership into SQL comments, JSDoc and hover text. They do not generate update triggers.
- **Multiple files.** `use * from './base'` or `import './base'` merges namespaces from another file. Missing files and cycles produce `PROJECT.IMPORT_NOT_FOUND` and `PROJECT.IMPORT_CYCLE` diagnostics.

Underneath, `@yeti-org/parse` uses [Chevrotain](https://chevrotain.io/) and produces a typed AST plus diagnostics with source locations. The parser recovers after mistakes, so one bad field does not hide the rest of the file, and attribute parameters carry their kinds, so a generator can tell `@default('42')`, `@default(42)` and `@default(now())` apart without guessing.

That AST is the contract of the ecosystem. Parser, generators, differ, type generator, language server and diagram read the same nodes; every package is usable on its own, and none depends on the CLI. There is one parser and one AST behind the CLI, the editor, the playground and the diagram, so a schema cannot mean different things in different tools.

### One relationship, one name

Relationships are where schema languages usually accumulate competing representations: an inline foreign key here, a relation field there, a back-relation guessed from an array. Yeti declares one once:

```yeti
ref posts.author_id > users.id [onDelete: cascade]
```

That line yields the PostgreSQL foreign-key constraint **and** the TypeScript relationship properties (`Post.author: Users` on the foreign-key side, `Users.posts: Posts[]` on the inverse side), plus the Zod ones when relations are enabled. The operators cover cardinality: `>` many-to-one, `<` one-to-many, `-` one-to-one (which also adds a unique constraint), `<>` many-to-many (a join table, or an existing entity through `through:`). Endpoints can be composite or namespace-qualified.

Names are inferred, never silently invented. A single-column `author_id` becomes `author`; collisions raise `VALIDATE.RELATION_PROPERTY_COLLISION` and ask for `as:` or `inverse:` rather than appending a number. One resolved model (`resolveRelationships(ast)` in `@yeti-org/parse`) feeds validation, SQL expansion, TypeScript/Zod generation and the diagram, so those outputs cannot disagree about what a relationship is.

## It gives you syntax, not an architecture

The freedom is deliberate, and so is the familiar syntax. If you have used Prisma's schema file, DBML or another DX-focused database tool, the shape of a `.yeti` file will feel known: namespaces, entities, fields, attributes, defaults, enums, relations, completion and diagnostics in the editor, a formatter. That familiarity is a feature. A schema language should be pleasant to write and easy to review.

What Yeti borrows is the ergonomics. What it leaves behind is the assumption that a schema tool should also own your application. There is no generated client, no query API, no runtime, no migration engine and no required project layout. The output is SQL, TypeScript and Zod: formats that fit into whatever architecture you already chose. Use repositories or direct SQL. Build a monolith, services, a server-rendered app or a separate API. Query through [PgBuddy](/writing/you-probably-dont-need-an-orm-in-2026/), postgres.js, another query layer or raw SQL. [Validate with Zod at the fetcher](/writing/let-the-fetcher-validate/). Yeti supplies the schema and its exports; the application stays yours.

That is what I mean when I say Yeti does not hold you hostage for the sake of developer-friendly syntax. You can take the syntax and the generated artefacts and leave everything else. If you outgrow Yeti, you still have plain SQL migrations, TypeScript interfaces and Zod schemas; there is no runtime to unpick. A tool that is hard to leave is not a feature; it is a liability. Good developer experience should give you more freedom than you had before, not a framework you did not ask for.

## How it compares to Prisma, Drizzle, DBML and ZenStack

It is tempting to file Yeti next to the schema feature of an ORM. The overlap is the syntax; the disagreement is scope. The useful question is what each tool wants to own.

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

The argument here is not that any of these are bad trades. It is narrower: the ergonomics of a schema language should not require buying the rest of the architecture. Yeti borrows the syntax and returns plain SQL, TypeScript and Zod. You still choose the query layer, the migration runner and the framework. The [source comparison](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md) goes deeper feature by feature.

## Generate SQL you can read and run

`yeti generate schema.yeti --dialect postgres` turns the blog schema into PostgreSQL DDL. It is ordinary DDL, with no wrapper, no metadata table and no runtime dependency:

```sql yeti:blog:postgres
```

The `@email` attribute produced the `CHECK` alongside the column. Change `--dialect` and the same file targets MySQL, SQLite or SQL Server. A shared traversal in `@yeti-org/generator` walks the AST; each dialect supplies type mapping, identifier quoting, auto-increment syntax and templates. Output is deterministic: same schema and dialect, same SQL.

The refusal matters as much as the output. Arrays and composite types are PostgreSQL-only; other generators reject them instead of emitting SQL that fails later. Regex validators such as `@email`, `@url`, `@uuid`, `@phone` and `@regex` become SQL `CHECK` constraints on PostgreSQL and MySQL but stay Zod-only on SQLite and SQL Server, which have no native regex operator. Unsupported index features are rejected or ignored according to the dialect. You find out at generation time, not in production. Apply the SQL with `psql`, your database client or the runner you already use; nothing from Yeti ships to production.

## Types and validators from the same AST

`yeti types` reads the same AST and emits TypeScript interfaces or Zod schemas:

```bash
yeti types schema.yeti -o types.ts
yeti types schema.yeti --zod -o schemas.ts
```

For the blog schema, the TypeScript output is:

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

And with `--zod`, the same fields become runtime validators:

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

Notice that the `@email` attribute came through in both places: a SQL `CHECK` on the users table and `.email()` on the Zod string. The rules hold across schemas:

- Fields are nullable by default (`T | null`), unless `!`, `@not_null`, a primary key or membership in a composite primary key makes them required. Enums become string unions or `z.enum(...)`; aliases, composite types and views become named types, interfaces and read-only shapes.
- Validation attributes become Zod chains and SQL `CHECK` constraints where the dialect can express them, and each accepts an optional message. Cross-field checks become `.superRefine()`. Transformations such as `@trim`, `@lower` and `@upper` stay application-only, because a `CHECK` cannot change a stored value.
- `json` and `jsonb` map to `unknown` on purpose; the database does not enforce a shape, so the type does not pretend it does. `@map` keeps the logical name in TypeScript, multi-namespace type names are prefixed to avoid collisions, and doc comments and lifecycle attributes become JSDoc.
- Relationship fields are optional properties, and Zod omits them by default because cycles need lazy schemas; `generateZod(ast, { relations: true })` emits `z.lazy(() => Users).optional()`.

The generated Zod schema describes a database row, not your API. Narrow it for each endpoint with `.pick()` and `.omit()`, and handle what JSON does to the types — a numeric or bigint column may arrive as a string — with transforms or a serializer. That is where the other two posts sit. [You Probably Don’t Need an ORM in 2026](/writing/you-probably-dont-need-an-orm-in-2026/) makes the runtime case for keeping SQL and generating Zod from PostgreSQL; [Let the Fetcher Validate](/writing/let-the-fetcher-validate/) puts that Zod at the network boundary. Yeti is the schema layer underneath both.

## It would rather fail than guess

A schema language earns its keep before SQL exists. `@yeti-org/validate` checks what the grammar cannot: duplicate names, missing foreign-key targets, invalid referential actions, empty enums, primary-key problems and relationship collisions. Unknown types are warnings so database-native types pass through. Findings carry a severity, a message and usually a code and location; `yeti validate` exits `3` on errors, warnings do not stop generation, and `yeti format --check` brings the same gate to formatting. The editor shows the same diagnostics because it runs the same validator.

The database gets a vote. `yeti pull` reads an existing database's catalog for PostgreSQL, MySQL, SQLite or SQL Server into the same AST the parser produces, then renders a `.yeti` schema. Tables, columns, defaults, keys, indexes, foreign keys and comments come back where the engine exposes them. Not all of it survives: SQLite reports type affinity and has no namespaces, enums or comments to recover; MySQL inline enums come back with generated names; SQL Server check-constraint enums and computed columns are not reconstructed. Pull once, read the output, run `yeti validate`. It is a starting point, not an oracle.

`yeti diff old.yeti new.yeti` compares two schemas and prints the SQL to move between them. It does not connect to a database or apply anything, and it supports PostgreSQL and SQLite today. The interesting part is what it refuses to guess. A missing table or column is a drop; a rename needs `@renamed_from('old_name')`. Destructive changes are refused unless you pass `--allow-destructive`. PostgreSQL enum removal or reordering stops with `DIFF.ENUM_VALUES_CHANGED`; SQLite changes that need a table rebuild stop with `DIFF.SQLITE_REBUILD_REQUIRED` instead of emitting SQL that fails on the server. The SQL is the deliverable; what happens next belongs to a migration tool.

| Situation | A quiet tool would | What Yeti does |
| --- | --- | --- |
| A table or column disappears | drop and recreate, or guess a rename | emit a drop, or a rename when `@renamed_from` says so |
| A change is destructive | emit the `DROP` | exit `3` and list what it refused until `--allow-destructive` |
| Two relationships want the same property | add a suffix or overwrite | validation error asking for `as:` or `inverse:` |
| A dialect lacks a feature | emit invalid SQL or skip silently | generator diagnostic or error |
| PostgreSQL enum values are removed | emit a broken `ALTER TYPE` | `DIFF.ENUM_VALUES_CHANGED` |
| SQLite cannot alter a column | emit SQL that fails at runtime | `DIFF.SQLITE_REBUILD_REQUIRED` |
| An import is missing or cyclic | crash during a later step | `PROJECT.IMPORT_NOT_FOUND` / `PROJECT.IMPORT_CYCLE` |
| The schema has errors | generate anyway | exit `3` with coded, located diagnostics |

None of those refusals is friction for its own sake. Each marks a decision that belongs to the person who owns the schema. A tool that guesses well most of the time is harder to trust than one that tells you exactly what it could not know.

## Migrations should be plain SQL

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

For an initial schema, `yeti generate schema.yeti --dialect postgres` produces the DDL that goes in the first migration. The down section is yours to write; dbmate needs both markers, but only you know whether a change can be reversed safely. If it cannot, say so in the file instead of pretending a working rollback exists. And because dbmate can dump `schema.sql`, the resulting database schema can be reviewed in git beside the migration that changed it.

Plain SQL has a limit. A direct `ALTER TABLE` is not always safe against a live database. Adding a column is fine. Changing a column's type or adding a constraint while old and new versions of the application are both running is a different problem.

If your team already uses a migration tool, keep it. [Flyway](https://github.com/flyway/flyway) runs versioned SQL migrations and tracks applied changes. [Liquibase](https://github.com/liquibase/liquibase) manages schema changes as changesets, including SQL changesets. Both can apply SQL that `yeti diff` produces. The rules from dbmate carry over: the statements stay SQL and the runner owns history.

[pgroll](https://github.com/xataio/pgroll), from Xata, is built for the live-database problem on PostgreSQL. It performs expand/contract migrations: old and new schema versions live side by side through views, both sets of clients keep working while data is backfilled, and the change can be completed once old clients drain or rolled back before then. pgroll's migration files are YAML (or JSON) rather than SQL, describing operations such as `create_table`, `add_column`, `alter_column` and `create_index`. That is not a dead end for plain SQL: [`pgroll convert`](https://pgroll.com/docs/latest/cli/convert) reads a SQL migration file and writes a pgroll-friendly YAML migration (or JSON with `--json`):

```bash
pgroll convert migrations/002_add_summary.sql
```

Any `up` and `down` migrations it generates still have to be filled in by hand because pgroll cannot infer them. For a raw-SQL escape hatch inside a pgroll migration, pgroll also has a `sql` operation with `up` and `down`; its documentation warns that raw SQL cannot give you pgroll's zero-downtime guarantees, so use the typed operations when those guarantees matter.

So the split is deliberate. Yeti describes the target schema and produces the SQL to reach it. dbmate, Flyway, Liquibase or your existing runner applies straightforward migrations; pgroll handles changes that need more than one live schema version. The migration tool owns execution, history and risk; Yeti owns the schema and the diff.

## The tooling around the file

### Plugins are steps in the build

Every project has a rule the schema language should not know about: an `org_id` column on every table, a naming convention, `GRANT` statements after the DDL. `@yeti-org/plugins` gives you three hooks: `transformAst`, `validate` and `generate`. They run in the order you pass them; each sees the previous plugin's AST or SQL. A custom rule returns the same diagnostic shape as the built-in validator (code, severity, message, location), so it gets the same exit code and report format. `generate`, `validate` and `types` all accept `--plugin`.

A plugin is a step in your build and a file to maintain. The documentation is direct that you should not use one for something the language supports; the right use is project-specific policy or extra SQL. Plugins run with full process access in the CLI, so they are trusted code.

### The editor runs on the same core

A schema is edited far more often than it is generated. Yeti's VS Code extension, language server (`yeti lsp`, also packaged as `yeti-lsp`) and `@yeti-org/monaco` for browser editors use the same parser and validator as the CLI: diagnostics, completion for keywords, types, attributes, entities, enums and foreign-key targets, hover, go-to-definition, rename, document symbols, formatting and project-aware imports. The VS Code extension bundles the server and adds a diagram preview with pan, zoom, saved positions, colours, collapse and filtering, plus a **Generate SQL** command for the selected dialect. `@yeti-org/diagram` exposes the same UI through `mountDiagram({ container, postMessage })`.

The [playground](https://www.kojha.com.np/yeti/playground/) is the quickest way to see the idea. It runs the parser, validator and all four generators in the browser. Load Minimal, Blog, Shop, SaaS, Analytics, Indexes or Kitchen sink, switch the output between SQL, AST, TS and Zod, and switch the dialect between PostgreSQL, MySQL, SQLite and SQL Server. It shows inline diagnostics, formats, copies, downloads, and keeps the schema and dialect in a shareable link. It uses the same Monaco tokens and core packages as the extension, so a schema that validates cleanly in one validates cleanly in the other.

That is a reliability property, not just convenience. The first signal for a schema error is the editor squiggle, not production; sharing the parser and validator between authoring and CI makes the earliest signal the accurate one.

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

::::accordion exclusive
:::item Isn’t this just another ORM?
No. Yeti has no runtime and does not talk to your database at query time. It generates SQL and TypeScript/Zod source. If you want a query helper, use one with it; if you want an ORM's runtime features, use an ORM. Yeti replaces the schema layer, not the runtime.
:::

:::item My database is already the source of truth.
Keep it that way. Run `yeti pull` to capture the database in a `.yeti` file, commit it, and generate types and Zod from it. Or skip the file and use [Kanel](https://github.com/kristiandupont/kanel) plus Zod as described in [the PgBuddy post](/writing/you-probably-dont-need-an-orm-in-2026/). The rule is one source, not a particular direction. Schema-first pays off when you want to review schema changes in a pull request, generate DDL for a new database, or target more than one dialect; database-first pays off when the live database is the only authority you trust.
:::

:::item Why not just write SQL by hand?
For three tables and a stable schema, do. For anything larger, the repetition is in keys, constraints, enums, indexes and dialect differences, and the error is in the hand-typed copy. Yeti still lets you put raw SQL where it belongs: `@check`, `view` bodies with `sql('...')`, expression and partial indexes, and plugin generate hooks. The generated SQL is ordinary DDL you can read in review.
:::

:::item Do I still need dbmate or pgroll?
Yes. Yeti generates the schema and the SQL; dbmate, Flyway, Liquibase, pgroll or another runner applies it and records what happened. `yeti diff` deliberately does not connect to a database, apply SQL or maintain a history table.
:::

:::item I use MySQL or SQL Server.
Generate, pull, types, Zod, formatting, validation and the editor work for both. Diff does not yet. If your workflow depends on generated migrations on those dialects, wait or pair Yeti with a migration tool; for schema authoring and typing, it is usable today.
:::

:::item I already use Prisma, Drizzle or DBML.
The comparison is [in the docs](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md), and the honest summary is that they overlap on schema definition and differ on scope. Prisma and Drizzle bring ORM runtimes and migrations; DBML is aimed at diagrams and database markup; Yeti is a DDL-first schema language with validation, introspection, diffing, TypeScript/Zod output, an LSP and plugins, and no runtime. If you need an ORM's query API, policies or typed JSON, Yeti does not claim those. If you want one schema to drive plain SQL, types and validators across dialects, with diffs where supported, that is exactly its scope.
:::

:::item Does generation lock me in?
No. The outputs are plain SQL, TypeScript and Zod that you commit. The libraries are published separately, so you can use one piece without the CLI, and if you stop using Yeti the migrations, types and validators remain.
:::

:::item What about drift after I generate?
Generating once is not a guarantee. You still validate in CI, format with `--check`, diff before applying migrations, and pull when the database might have changed outside your process. The toolchain makes each check one command and gives each failure a code; it does not watch your database for you.
:::
::::

## Where Yeti stops

No tool is reliable by being bigger than its scope. Yeti is a schema tool, and it is still pre-1.0.

What it does not do:

- **It is not an ORM or a query layer.** There is no runtime, no generated client, no query builder and no identity map. You still write SQL or use whatever runtime you prefer: PgBuddy, postgres.js, your database driver.
- **It is not a migration runner.** `yeti diff` writes SQL. Applying migrations, ordering them and tracking what ran belong to your runner: dbmate, Flyway, Liquibase, Atlas, pgroll or a small script.
- **It does not enforce application rules.** Database `CHECK` constraints protect shape and some domain values. Authorization, ownership, business rules and access policies are not Yeti's job, and a schema cannot decide them.
- **It is a build-time tool with a trust boundary.** Schemas, plugins and connection strings are trusted input. Plugins run in the CLI's process. Generated SQL should be reviewed before it runs, especially with `--allow-destructive`. Use a read-only database account for `yeti pull` when you can.

What is not there yet:

- **Diff is PostgreSQL and SQLite only.** MySQL and SQL Server can generate and introspect, but `yeti diff` does not support them yet. SQLite diffing reports `DIFF.SQLITE_REBUILD_REQUIRED` for changes that need a table rebuild; writing that rebuild is your job. PostgreSQL enum removals and reordering report `DIFF.ENUM_VALUES_CHANGED` instead of running in place.
- **Introspection is not lossless.** SQLite normalizes type names to affinity and has no namespaces, enums or comments to recover. MySQL's inline enums come back as generated enum names. SQL Server does not reconstruct check-constraint enums, and computed columns are not represented as expressions. Always read a pulled schema before treating it as the source of truth.
- **Some features are dialect-limited.** Arrays and composite types are PostgreSQL-only; other generators reject them. Regex-based validators are Zod-only on SQLite and SQL Server. Native `@db.*` types are used on PostgreSQL, MySQL and SQL Server, ignored on SQLite, and fall back to the logical type when the dialect does not know them; pull emits logical types because native type introspection is not implemented yet.
- **Lifecycle attributes are metadata.** `@updated_at`, `@on_update` and `@on_create` become JSDoc and notes; automatic update triggers and separate create/update input types do not exist yet. Generated values such as `uuid()` are documented as application-managed. `json` columns are `unknown`.
- **The language is still growing.** Typed JSON, access policies and PostgreSQL RLS, computed fields, procedures and functions, foreign-key backing indexes, full partial composition and a selective module system are on the [roadmap](https://github.com/kiranojhanp/yeti/blob/main/docs/roadmap.md), not in the language today. Imports are whole-file; partials carry fields only. The syntax and APIs may change before 1.0.

And one limit that is not a roadmap gap: a generated row schema is not your API contract. It says what the database row looks like, not what an endpoint should accept or return. Narrow it with `.pick()` and `.omit()`, add the transforms that match the wire format, and enforce the result at the boundary. [Let the Fetcher Validate](/writing/let-the-fetcher-validate/) is the full argument for that half.

## What it comes down to

Reliability in the schema layer is not a feature you add at the end. It is what you get when a fact has one home and every derived copy comes from it. One `.yeti` file owns the schema. A typed AST carries it through the pipeline. Validation catches contradictions before SQL exists. Generators produce deterministic DDL and types; introspection brings the real database back into the same shape; diff turns a change into reviewed migration SQL and refuses to guess; the language server and playground put the same rules in the editor; plugins make project-specific policy an explicit step in the build.

That is what I mean by an ecosystem for building applications reliably: write once, export everywhere. Prisma and Drizzle make the schema part of an ORM; DBML makes it documentation; Yeti makes it a source you compile. The output is plain SQL, TypeScript and Zod, and the architecture stays yours.

[Yeti](https://github.com/kiranojhanp/yeti) is open source under MIT. The [README](https://github.com/kiranojhanp/yeti#readme) has the quick start and command reference; the [docs](https://github.com/kiranojhanp/yeti/blob/main/docs/README.md) have the guides. The [playground](https://www.kojha.com.np/yeti/playground/) lets you load an example and flip between SQL, AST, TypeScript and Zod for all four dialects in a browser tab, and the [VS Code extension](https://marketplace.visualstudio.com/items?itemName=kiranojhanp.yeti) brings it into the editor. The libraries are published on npm as `@yeti-org/*`.

```bash
npm install -g @yeti-org/cli
```

Write the schema once and export it everywhere: SQL, types, validators, editor tooling. Validate it, keep migrations in plain SQL, diff the next change, regenerate what depends on it. When the database disagrees, fix the side that broke the schema; when the schema changes, regenerate. The schema has one source; the rest of the application is yours to design. That is the whole discipline.
