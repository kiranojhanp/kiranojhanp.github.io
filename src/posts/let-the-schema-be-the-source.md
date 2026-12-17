---
title: "Let the Schema Be the Source"
date: 2026-12-18
draft: false
summary: "Every application has a database schema, and most codebases keep several copies of it: migrations, ORM models, TypeScript types, validators. Yeti's philosophy is write once, export everywhere: one .yeti file exports SQL for four databases, plain-SQL migrations, TypeScript types and Zod schemas, without owning your runtime or architecture. Here is how it works, how it fits migration tools like dbmate, Flyway, Liquibase and pgroll, and where it stops."
---

Every application has a database schema. In most codebases it exists in at least four places: the SQL the database actually runs, the migrations that got it there, the ORM models or schema files checked into the repository, and the TypeScript interfaces and runtime validators the application imports. None of those is wrong on its own. They are copies, and copies drift.

Rename a column and the migration, model, type, validator, query and documentation each have to follow. Make a column nullable and the compiler still accepts `string`, the validator still says something else, and the database finds out when a write arrives. Add an enum value and the API contract may reject it. The mismatch never announces itself at the edit. It shows up later, in a request, a report or a failed deploy, far from the change that caused it.

The usual response is another layer. An ORM generates a client from its own schema. A migration tool generates SQL. A type generator exports interfaces. A validation library gets configured alongside. Each layer removes one kind of typing and adds another place where the schema is restated. The copies still drift; there are just more tools to keep in sync.

I built [Yeti](https://github.com/kiranojhanp/yeti) around a smaller idea. Let the schema be the source. Write it once in a `.yeti` file, parse it into one typed AST, validate that AST, and generate everything else from it: DDL for four databases, plain-SQL migrations, TypeScript interfaces, Zod schemas, editor diagnostics and diagrams. No runtime, no query builder, no migration framework to adopt. A schema language and an ecosystem of small packages around it.

That idea is the thread running through what follows. I'll start with why schema drift is a reliability problem, then explain the philosophy and scope of the toolchain, then walk through the pipeline from the `.yeti` file to the database and back. I'll finish with what changes in practice, the objections, and where Yeti stops. You do not need to know anything about Yeti to follow along.

## Why schema drift is a reliability problem

Reliability is usually discussed as uptime. For an application, it is also whether the value your code reads is the value the database stores, whether the migration you reviewed is the one that ran, and whether the type in your editor describes the bytes that arrive.

Schema drift fails all three, quietly. A migration makes `body` optional while the TypeScript interface still says `string`; the bug appears when a template calls `body.trim()` on `null`. A new role is added to the database enum and TypeScript still has the old union; the write succeeds in one place and fails validation in another. Someone renames a table directly in production and the next generated migration proposes dropping the old one. A test suite runs against SQLite while production runs PostgreSQL, and one schema is written twice because each database needs different DDL.

The lesson I keep landing on is that agreement by hand does not scale. Types, migrations and validators only describe the same application when they describe the same schema. The most reliable way to make them agree is to stop maintaining separate definitions and derive all of them from one source. Then "the schema changed" has one meaning, every artifact changes with it, and a mismatch fails at the first step that sees it instead of in production.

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

## It gives you syntax, not an architecture

The freedom is deliberate, and so is the familiar syntax. If you have used Prisma's schema file, DBML or another DX-focused database tool, the shape of a `.yeti` file will feel known: namespaces, entities, fields, attributes, defaults, enums, relations, completion and diagnostics in the editor, a formatter. That familiarity is a feature. A schema language should be pleasant to write and easy to review.

What Yeti borrows is the ergonomics. What it leaves behind is the assumption that a schema tool should also own your application. There is no generated client, no query API, no runtime, no migration engine and no required project layout. The output is SQL, TypeScript and Zod: formats that fit into whatever architecture you already chose. Use repositories or direct SQL. Build a monolith, services, a server-rendered app or a separate API. Query through [PgBuddy](/writing/you-probably-dont-need-an-orm-in-2026/), postgres.js, another query layer or raw SQL. [Validate with Zod at the fetcher](/writing/let-the-fetcher-validate/). Yeti supplies the schema and its exports; the application stays yours.

That is what I mean when I say Yeti does not hold you hostage for the sake of developer-friendly syntax. You can take the syntax and the generated artefacts and leave everything else. If you outgrow Yeti, you still have plain SQL migrations, TypeScript interfaces and Zod schemas; there is no runtime to unpick. A tool that is hard to leave is not a feature; it is a liability. Good developer experience should give you more freedom than you had before, not a framework you did not ask for.

## One file, one AST

Here is a schema for a small blog:

```yeti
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
- **Enums everywhere.** A Yeti enum becomes a native `CREATE TYPE ... AS ENUM` on PostgreSQL, an inline `ENUM(...)` on MySQL, and `TEXT`/`NVARCHAR` plus a `CHECK` on SQLite and SQL Server. Individual members can carry `@map` for a physical value and `@note` for documentation.
- **Validation.** Attributes such as `@email`, `@length(8, 64)`, `@gte(0)` and cross-field checks become Zod constraints and, where the dialect can express them, SQL `CHECK` constraints. `@check('total >= 0', name: 'total_positive')` is raw SQL for the database only.
- **Lifecycle metadata.** `@updated_at`, `@on_create(uuid())` and `@on_update(now())` record who owns a value and show up as JSDoc in generated types. They do not generate update triggers.
- **Multiple files.** `use * from './base'` or `import './base'` merges namespaces from another file. Missing files and cycles produce `PROJECT.IMPORT_NOT_FOUND` and `PROJECT.IMPORT_CYCLE` diagnostics.

Underneath, `@yeti-org/parse` is the root package. It uses [Chevrotain](https://chevrotain.io/) and produces a typed AST plus diagnostics with source locations. Its parser uses error recovery, so a mistake in one field does not hide the rest of the file. Attribute parameters carry their kinds along with their values, which means `@default('42')`, `@default(42)` and `@default(now())` are not three strings a generator has to guess about; the AST already knows a string from a number from an expression.

That AST is the contract of the ecosystem. Every other package consumes the same node types, and no package depends on the CLI: `@yeti-org/parse` can be called from your own tooling, `@yeti-org/generator` can be paired with a dialect, `@yeti-org/ts` can turn an AST into types and Zod. The CLI only wires the stages together. That matters for reliability in a small way: there is one parser and one AST behind the CLI, the language server, the playground and the diagram, so a schema cannot mean different things in different tools.

## One relationship, one name

Relationships are where schema languages usually accumulate competing representations: an inline foreign key here, a relation field there, a back-relation guessed from an array, a constraint name inferred from a convention. Yeti now has one recommended syntax for them, and it feeds more than the generator.

A top-level `ref` declares a relationship once:

```yeti
ref posts.author_id > users.id [onDelete: cascade]
```

From that line Yeti derives the PostgreSQL foreign-key constraint **and** the TypeScript relationship properties (`Post.author: Users` on the foreign-key side, `Users.posts: Posts[]` on the inverse side), along with the Zod ones when relations are enabled. The operators map to cardinality: `>` is many-to-one, `<` one-to-many, `-` one-to-one (which also adds a unique constraint), and `<>` many-to-many (which generates a join table, or uses an existing entity with `through:`). Endpoints can be composite (`ref order_items.(order_id, region) > orders.(id, region)`) or namespace-qualified. A `~>` / `~<` / `~-` logical ref generates properties for a relation that has no foreign key. Settings such as `as:`, `inverse:`, `map:`, `onDelete:` and `onUpdate:` go in brackets after the endpoints.

Naming is inferred, but never silently invented. Without `as:`, a single-column `author_id` becomes `author`; a composite relationship uses the singular target entity name. Without `inverse:`, the inverse takes the source entity's name. When two refs would produce the same property name, validation raises `VALIDATE.RELATION_PROPERTY_COLLISION` and asks for `as:` or `inverse:`. It does not append a number, and it does not pick one. A self-reference without `inverse:` gets a warning. When two refs point at the same entity, you name them distinctly:

```yeti
ref posts.author_id > users.id [as: author, inverse: authored_posts]
ref posts.editor_id > users.id [as: editor, inverse: edited_posts]
```

The resolved relationship model is one representation (`resolveRelationships(ast)` in `@yeti-org/parse`). Validation, SQL expansion, TypeScript and Zod generation, and the diagram read from it instead of each deriving relationships its own way. That is why a ref produces both the constraint and the `author?: Users` property without those two outputs being separately maintained, and why a new consumer of relationships does not need to learn a second model.

The older forms — inline `@fk`, composite `@fk`, `@relation` and entity-typed relation fields — still work. They are deprecated, and there is a mechanical way off them: `yeti migrate refs <file>` rewrites them as top-level refs without changing generated DDL. It preserves relation-field property names by moving them into `as:`/`inverse:`, is idempotent, and reports what it skips and why (a `through:` join, a logical-only relation, a declaration with a comment worth keeping) instead of guessing. That is what a responsible deprecation looks like: an additive new form, a migration command that keeps the generated SQL unchanged, and a list of what needs a human.

## Validate before you generate

A schema language earns its keep before any SQL exists. `@yeti-org/validate` walks the AST and checks what the grammar cannot: duplicate namespaces, entities, fields, enums and enum values; foreign keys pointed at missing tables or columns; invalid referential actions; empty enums; composite constraints that name missing fields; missing or multiple primary keys; and relationship property collisions. Unknown column types are reported as warnings rather than errors, so database-native types pass through.

Every finding carries a severity and a message, and usually a code and a source location. A short schema with a foreign key to a missing table and no primary key reports:

```text
schema.yeti:3:25: error [VALIDATE.UNKNOWN_FK_TARGET]: Foreign key references unknown table "ghosts" in namespace "app"
schema.yeti:2:3: warning [VALIDATE.MISSING_PRIMARY_KEY]: Entity "posts" has no primary key
```

`yeti validate` exits with code `3` when any error-severity diagnostic is present. Warnings are printed but do not stop the build. `yeti format --check` is a CI gate in the same way: it exits `3` when a file is not in canonical form. `yeti parse` exposes the AST as JSON, and `--json` output on the CLI commands gives scripts `{ ok, errors }` or the command's own structured result.

The exit codes are worth committing to memory:

| Code | Meaning |
| ---: | --- |
| `0` | Success |
| `1` | Internal error (read failure, plugin failure, generator failure) |
| `2` | Usage error (bad flag, missing required option) |
| `3` | Schema findings (parse errors, validation errors, unformatted file, destructive diff refused) |

Failing early is not tidiness. A missing foreign-key target caught by `yeti validate` costs a second. The same mistake caught by a failed deployment, or by a constraint that only fails on one write path, costs much more.

## Generate SQL you can read and run

`yeti generate schema.yeti --dialect postgres` turns the blog schema into PostgreSQL DDL. It is ordinary DDL, with no wrapper, no metadata table and no runtime dependency:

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

The `@email` attribute produced the `CHECK` alongside the column. Change `--dialect` and the same file targets PostgreSQL, MySQL, SQLite or SQL Server. The generators share one traversal in `@yeti-org/generator` (`BaseSQLGenerator`) and one dialect interface; each dialect package supplies its type mapping, identifier quoting, auto-increment syntax and templates. The shape is the same split DBML uses between a schema model and a database exporter: the traversal knows what a foreign key or a unique constraint is, and the dialect knows what that looks like in its SQL.

The differences are not cosmetic, so the dialect owns them:

| | PostgreSQL | MySQL | SQLite | SQL Server |
| --- | --- | --- | --- | --- |
| Auto-increment | `SERIAL` | `INT AUTO_INCREMENT` | `INTEGER PRIMARY KEY AUTOINCREMENT` | `INT IDENTITY(1,1)` |
| Enum | `CREATE TYPE ... AS ENUM` | inline `ENUM(...)` | `TEXT` + `CHECK (... IN ...)` | `NVARCHAR(255)` + `CHECK (... IN ...)` |
| Notes | `COMMENT ON` | `COMMENT` clause | ignored | extended properties |

Output is deterministic. Same schema and dialect, same SQL, so generated output can be reviewed, committed or diffed like any other source file. Adding a database is a package with a dialect implementation and tests, not a fork of a framework.

The other half of reliability here is refusal. Arrays and composite types are PostgreSQL-only; the other generators reject them instead of emitting SQL that the server will reject. Regex-based validators such as `@email`, `@url`, `@uuid`, `@phone` and `@regex` become SQL `CHECK` constraints on PostgreSQL and MySQL, but stay Zod-only on SQLite and SQL Server because those engines have no native regex operator. Full-text indexes are rejected on SQLite and SQL Server, expression indexes are rejected on SQL Server, and MySQL ignores `where:` on an index because it has no partial indexes. You find out at generation time, not in production.

The output is plain SQL. Apply it with `psql`, your database client or the runner you already use. Nothing from Yeti ships to production.

## Let the database answer back

A schema file is still a claim about a database until you compare it with the database. `yeti pull` reads an existing database's catalog and builds the same AST the parser produces, then renders it as a `.yeti` schema:

```bash
# PostgreSQL
yeti pull --dialect postgres --url "$DATABASE_URL" --schema app -o schema.yeti

# SQLite
yeti pull --dialect sqlite --path app.sqlite -o schema.yeti
```

Introspection works for all four dialects. It recovers tables, columns, defaults, primary keys, unique constraints, indexes, foreign keys with their referential actions, and comments where the engine exposes them. On PostgreSQL it recovers schemas, native enums, arrays, composite types and serial columns; on MySQL it turns inline enums back into Yeti enums; on SQL Server it reads `MS_Description` extended properties for notes. The introspectors are driver-agnostic: each accepts a small query interface (`{ rows }` for PostgreSQL, `prepare().all()` for SQLite, and so on), so tests run them against PGlite and `better-sqlite3` without a live server.

Pull is how an existing database joins the ecosystem without a rewrite. It is also not lossless, and the documentation says so plainly. SQLite reports type affinity, so a `varchar(255)` may come back as `text`; SQLite also has no namespaces, enums or comments to recover. MySQL's inline enums become separate generated enum names because that is how MySQL stores them. SQL Server check constraints that restrict a column to a list of values are not reconstructed as Yeti enums, and computed columns are not represented as expressions. Pull once, read the output, run `yeti validate`, rename generated enum names and add what the database cannot tell you. Pull is a starting point, not an oracle.

The point is not that the database should stop changing. It is that the schema file and the database now share a representation. You can pull a deployed database and compare it with the schema in your repository; `yeti parse` prints that AST as JSON, which makes the comparison toolable.

## Diffs should refuse to guess

`yeti diff old.yeti new.yeti` compares two schema ASTs and writes the SQL needed to move from one to the other:

```bash
yeti diff old.yeti new.yeti -o migrations/002_change.sql
```

It does not connect to a database and it does not apply anything. It supports PostgreSQL and SQLite today and covers tables, columns, types, nullability, defaults, primary keys, unique constraints, indexes, foreign keys, referential actions, comments and enum value additions where the database allows them.

The interesting part is what it refuses to do.

**It never guesses a rename.** A missing table or column is a drop. If you mean a rename, declare it with `@renamed_from('old_name')` on the entity or field:

```yeti
entity users @renamed_from('people'):
  id: serial @pk
  name: varchar(120) @renamed_from('full_name')
```

Then the diff emits `ALTER TABLE ... RENAME TO` and `ALTER TABLE ... RENAME COLUMN`. Renames run before drops, so constraints are dropped under the old name. If the source named in `@renamed_from` does not exist, the command reports `DIFF.RENAME_SOURCE_NOT_FOUND` and exits `3`.

**Destructive changes are opt-in.** Dropping a table, dropping a column and some type changes are destructive. Without a flag the command refuses and lists what it would have done:

```text
Refusing destructive changes. Re-run with --allow-destructive:
  - Drop column "users.role"
  - Drop table "app.posts"
```

Pass `--allow-destructive` when you mean it. The flag marks intent; it is not a backup.

**Database limits become diagnostics, not broken migrations.** PostgreSQL lets you add enum values in place, but removing or reordering them cannot be done with `ALTER TYPE`. The differ reports `DIFF.ENUM_VALUES_CHANGED` and stops so you can rebuild the type deliberately. SQLite cannot alter many column properties in place and cannot add a primary key or unique constraint with `ALTER TABLE`; for those changes it reports `DIFF.SQLITE_REBUILD_REQUIRED` instead of emitting SQL that fails on the server. When `--transaction` wraps the output in `BEGIN; ... COMMIT;`, the CLI also warns if the migration adds a PostgreSQL enum value, because on older server versions a new enum value may not be usable inside the same transaction.

Each diff result is a list of statements with an ordering phase and a `destructive` flag, plus diagnostics. `--json` exposes that shape. The SQL is the deliverable; what happens next belongs to a migration tool.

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

## Types and validators from the same source

The database side of the pipeline ends with plain SQL. The application side starts from the same AST. `yeti types` reads it and emits TypeScript interfaces or Zod schemas:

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

Notice that the `@email` attribute came through in both places: a SQL `CHECK` on the users table and `.email()` on the Zod string. The rules are consistent across schemas:

- Fields are nullable by default, so the generated type is `T | null`. `!`, `@not_null`, `@pk` and membership in a composite primary key make them required. That matches the database instead of assuming every column is filled.
- Enums become string unions or `z.enum(...)`. Type aliases become named types. Composite types become interfaces and `z.object(...)`, and views become read-only properties and `.readonly()`.
- `json` and `jsonb` map to `unknown` on purpose. The database does not enforce a shape for JSON, so the generated type does not pretend it does. Parse or cast at the edge where you know the shape.
- `@map` changes the physical table or column name only. Generated TypeScript keeps the logical name, so renaming a column in the database does not have to rename your application properties.
- With more than one namespace, type names are prefixed (`AppUsers`, `AuthUsers`) to avoid collisions; `--namespace-prefix` forces the prefix even for a single namespace.
- Validation attributes become Zod chains and SQL `CHECK` constraints where the dialect can express them. Each accepts an optional message (`@email('Enter a valid email')`). Cross-field checks such as `@requiredIf` and `@exactlyOneOf` become `.superRefine()`. Transformations such as `@trim`, `@lower` and `@upper` stay application-only, because a `CHECK` cannot change a stored value.
- Doc comments and lifecycle attributes become JSDoc. Relationship fields are optional properties because a row can exist without the related row being loaded. Zod omits relations by default because cycles need lazy schemas; `generateZod(ast, { relations: true })` emits `z.lazy(() => Users).optional()`.

The generated Zod schema describes a database row, not your API. Two things follow, and both matter if you send these types across the network. First, narrow the row for each endpoint: `Users.pick({ id: true, email: true, role: true })` is the shape the client sees, and `omit` is how you keep internal columns out of responses and inferred types. Second, database types are not necessarily what JSON carries — a numeric or bigint column may arrive as a string, for example — so use transforms or a serializer to make the schema match the wire format.

That is where the other two posts sit. [You Probably Don’t Need an ORM in 2026](/writing/you-probably-dont-need-an-orm-in-2026/) explains the runtime side: keep SQL, let PostgreSQL be the source, and generate Zod from it. [Let the Fetcher Validate](/writing/let-the-fetcher-validate/) puts that Zod at the network boundary so the fetcher checks what arrives. Yeti is the schema layer underneath them: one `.yeti` file that can be the source for the DDL, the diff, the types and the Zod.

## Plugins are steps in the build

Every project has a rule the schema language should not know about. A company convention might require an `org_id` column on every table, or want `GRANT` statements appended after the DDL. Yeti's plugin API covers those without turning them into hidden database state.

A plugin is a module with a `name` and one or more hooks:

- `transformAst(ast, context)` changes the AST before validation and generation
- `validate(ast, context)` adds diagnostics alongside the built-in validator
- `generate({ ast, dialect, sql })` returns replacement SQL or appends statements

Plugins run in the order you pass them, each seeing the output of the one before. They use the same diagnostic shape as the parser and validator, so a custom rule gets a code, a location and an exit code like any other finding:

```js
// require-org.mjs
export default {
  name: "require-org",
  validate(ast) {
    return ast.flatMap((namespace) =>
      namespace.entities
        .filter((entity) => !entity.fields.some((field) => field.name === "org_id"))
        .map((entity) => ({
          code: "PLUGIN.REQUIRE_ORG",
          severity: "error",
          message: `Entity "${entity.name}" must define an org_id field`,
          loc: entity.loc,
        }))
    );
  },
};
```

```bash
yeti validate schema.yeti --plugin ./require-org.mjs
```

The hooks are also available from code through `@yeti-org/plugins` (`definePlugin`, `applyAstPlugins`, `applyGeneratePlugins`), and `generate`, `validate` and `types` all accept `--plugin`. A plugin throwing is an internal error, not a schema finding: the CLI prints `Plugin error: ...` and exits `1`.

The documentation is direct that you should not use a plugin for something the language supports. A plugin is a step in your build and a file to maintain. The right use is project-specific policy or extra SQL: a required internal column, a naming convention, `GRANT` statements. For schema-level constraints and raw expressions, the language already gives you `@check`, `@note`, `view` bodies with `sql('...')`, expression indexes and `where:` predicates. And because plugins run with full process access in the CLI, they are trusted code; only load plugins you trust.

## Feedback in the editor, from the same core

A schema is edited far more often than it is generated. Yeti ships three editor surfaces, all built on the same packages the CLI uses: a VS Code extension, a language server (`yeti lsp`, also packaged as `yeti-lsp` for any LSP client), and `@yeti-org/monaco` for browser editors. They give diagnostics from the parser and validator, completion for keywords, types, attributes, entities, enums and foreign-key targets, hover, go-to-definition, rename, document symbols, formatting, and project-aware imports.

The VS Code extension bundles the language server, so it does not need the CLI on your `PATH`. It also adds a diagram preview with entities, views, keys and relationships, common layout choices, pan and zoom, draggable nodes whose positions persist, colors, collapse and filtering, and a **Generate SQL** command that renders the selected dialect into an editor beside the schema. `@yeti-org/diagram` is a reusable package with a `mountDiagram({ container, postMessage })` API, so the same UI can live in any browser container.

The [playground](https://www.kojha.com.np/yeti/playground/) is the fastest place to see write once, export everywhere in action. It runs the parser, validator and all four generators in the browser. Load the Minimal, Blog, Shop, SaaS, Analytics, Indexes or Kitchen sink example, then switch the output between SQL, AST, TS and Zod and the dialect between PostgreSQL, MySQL, SQLite and SQL Server. It shows inline diagnostics, formats, copies and downloads, and stores the schema and dialect in a shareable link. It uses the same Monaco tokens and core packages as the extension, so a schema that validates cleanly in one validates cleanly in the other — there is no editor-only understanding of the language.

That is a reliability property, not just a convenience. The feedback loop on a schema error is the editor squiggle; the build and runtime should not be the first places it is discovered. Sharing the parser and validator between authoring and CI makes the earliest signal also the accurate one.

## It would rather fail than guess

Step back and the same design choice repeats at every layer. Wherever a tool could fill a gap with a heuristic, Yeti stops and asks.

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

## What changes in practice

The day-to-day workflow is short.

For a new schema:

```bash
yeti validate schema.yeti
yeti generate schema.yeti --dialect postgres -o 001_init.sql
yeti types schema.yeti --zod -o schemas.ts
```

For an existing database:

```bash
yeti pull --dialect postgres --url "$DATABASE_URL" --schema app -o schema.yeti
yeti validate schema.yeti
```

For a change:

```bash
yeti diff schema.yeti next.yeti
# put the SQL in your runner's migration file, then apply it there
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

**“Isn’t this just another ORM?”** No. Yeti has no runtime and does not talk to your database at query time. It generates SQL and TypeScript/Zod source. If you want a query helper, use one with it; if you want an ORM's runtime features, use an ORM. Yeti replaces the schema layer, not the runtime.

**“My database is already the source of truth.”** Keep it that way. Run `yeti pull` to capture the database in a `.yeti` file, commit it, and generate types and Zod from it. Or skip the file and use [Kanel](https://github.com/kristiandupont/kanel) plus Zod as described in [the PgBuddy post](/writing/you-probably-dont-need-an-orm-in-2026/). The rule is one source, not a particular direction. Schema-first pays off when you want to review schema changes in a pull request, generate DDL for a new database, or target more than one dialect; database-first pays off when the live database is the only authority you trust.

**“Why not just write SQL by hand?”** For three tables and a stable schema, do. For anything larger, the repetition is in keys, constraints, enums, indexes and dialect differences, and the error is in the hand-typed copy. Yeti still lets you put raw SQL where it belongs: `@check`, `view` bodies with `sql('...')`, expression and partial indexes, and plugin generate hooks. The generated SQL is ordinary DDL you can read in review.

**“Do I still need dbmate or pgroll?”** Yes. Yeti generates the schema and the SQL; dbmate, Flyway, Liquibase, pgroll or another runner applies it and records what happened. `yeti diff` deliberately does not connect to a database, apply SQL or maintain a history table.

**“I use MySQL or SQL Server.”** Generate, pull, types, Zod, formatting, validation and the editor work for both. Diff does not yet. If your workflow depends on generated migrations on those dialects, wait or pair Yeti with a migration tool; for schema authoring and typing, it is usable today.

**“I already use Prisma, Drizzle or DBML.”** The comparison is [in the docs](https://github.com/kiranojhanp/yeti/blob/main/docs/comparison.md), and the honest summary is that they overlap on schema definition and differ on scope. Prisma and Drizzle bring ORM runtimes and migrations; DBML is aimed at diagrams and database markup; Yeti is a DDL-first schema language with validation, introspection, diffing, TypeScript/Zod output, an LSP and plugins, and no runtime. If you need an ORM's query API, policies or typed JSON, Yeti does not claim those. If you want one schema to drive plain SQL, types and validators across dialects, with diffs where supported, that is exactly its scope.

**“Does generation lock me in?”** No. The outputs are plain SQL, TypeScript and Zod that you commit. The libraries are published separately, so you can use one piece without the CLI, and if you stop using Yeti the migrations, types and validators remain.

**“What about drift after I generate?”** Generating once is not a guarantee. You still validate in CI, format with `--check`, diff before applying migrations, and pull when the database might have changed outside your process. The toolchain makes each check one command and gives each failure a code; it does not watch your database for you.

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

That is what I mean by an ecosystem for building applications reliably: write once, export everywhere. Not a framework that takes over the application, but a set of small, separately published packages that agree on one schema. The CLI composes them; you can use any part alone, and the architecture stays yours.

[Yeti](https://github.com/kiranojhanp/yeti) is open source under MIT. The [README](https://github.com/kiranojhanp/yeti#readme) has the quick start and command reference; the [docs](https://github.com/kiranojhanp/yeti/blob/main/docs/README.md) have the guides. The [playground](https://www.kojha.com.np/yeti/playground/) lets you load an example and flip between SQL, AST, TypeScript and Zod for all four dialects in a browser tab, and the [VS Code extension](https://marketplace.visualstudio.com/items?itemName=kiranojhanp.yeti) brings it into the editor. The libraries are published on npm as `@yeti-org/*`.

```bash
npm install -g @yeti-org/cli
```

Write the schema once and export it everywhere: SQL, types, validators, editor tooling. Validate it, keep migrations in plain SQL, diff the next change, regenerate what depends on it. When the database disagrees, fix the side that broke the schema; when the schema changes, regenerate. The schema has one source; the rest of the application is yours to design. That is the whole discipline.
