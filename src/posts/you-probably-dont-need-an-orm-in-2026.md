---
title: "You Probably Don’t Need an ORM in 2026"
date: 2026-06-15
draft: false
summary: "Writing SQL is cheaper now, but validation, types and the same repetitive query assembly still cost time. I built PgBuddy as a validation-first helper over postgres.js for the common majority of queries, with schemas generated deterministically from PostgreSQL by Kanel or Yeti and raw SQL as the deliberate stopping point. Here is how it works, how it compares, and when not to use it."
---

SQL is over fifty years old, and it is still the language every PostgreSQL query ends up in. Most database libraries for JavaScript begin from the opposite premise: that you should not write it yourself. Knex.js turns queries into method chains. Prisma generates a client from its own schema language. Drizzle and Kysely give you TypeScript-shaped query builders. Each adds a vocabulary between your application and the database.

In 2019, Gajus Kuizinas published [Stop using Knex.js](https://gajus.medium.com/stop-using-knex-js-and-earn-30-bf410349856c), an argument that the vocabulary rarely earns its place. SQL is a standard language built for working with relational data. Developers and DBAs already know it; a query builder is one more thing to learn, and its errors are usually described in its own terms instead of the database's. Most queries are static, the argument goes, so translating them adds a step with no return. A builder makes sense for queries that are genuinely assembled at runtime. Even there, tagged template SQL can bind values safely and make composition explicit. He had written [Slonik](https://github.com/gajus/slonik) around that idea.

I read the article and agreed with most of it. At the time I was a Software Engineer at dzangolab, my previous company (now rebranded to Prefabs Tech). We started using Slonik across our projects. It kept the SQL visible in the code and made safe parameter binding the ordinary path. For a long time it was the database layer I wanted to work in.

Then the boilerplate came back. Not because Slonik failed, but because a client and a query layer are different jobs. Dynamic filters, sorting, pagination and counts still had to be assembled for every endpoint. That query-builder layer was especially my responsibility, and I ended up writing our own builder for it. Later, after I left dzangolab, I tried postgres.js and found it much nicer to work with than I expected. That left one problem: the query builders available for it were generic systems that used postgres.js mostly as a driver, not as the style of the library. I wanted something smaller, built on the tag I was already using.

By June 2026, writing SQL had become cheap. That changed what a query builder should be. I built PgBuddy around the boundary I wanted: a validation-first helper for the common majority of PostgreSQL work, whose schemas are generated from the database itself, and which stops so raw SQL is one call away.

That history is the thread running through what follows. I'll start with what query builders cost, what Slonik got right, and where the boilerplate came from. I'll then turn to what postgres.js changed, why PgBuddy exists, and how its schemas, callbacks, relations and execution model work. The second half covers where it stops, why generated schemas give it an edge over tools such as Drizzle and Kysely, how it compares with Slonik, what the benchmarks say, and when you should pick something else. You don't need to know Slonik or PgBuddy to follow along.

## What query builders cost

Take a query simple enough to write in a single breath:

```sql
SELECT id, email FROM users WHERE status = 'active' ORDER BY created_at DESC LIMIT 25;
```

In a typical query builder, it becomes this:

```ts
await knex("users")
  .select("id", "email")
  .where({ status: "active" })
  .orderBy("created_at", "desc")
  .limit(25);
```

That is not hard to read, but it is two representations of the same request. You start by deciding what SQL you need, then translate it into the builder's vocabulary. When the query misbehaves, you debug in two places: the builder's call chain and the SQL it actually sent. When a DBA reviews it, or when you paste it into a SQL console, only one of those representations survives.

Four costs show up over time.

- **A second language over SQL.** A builder's method names have to be learned, remembered and kept current across versions. It does not remove the need to understand SQL either. You still have to know which index will be used, how NULL behaves in a comparison and what a lateral join does. The builder adds knowledge on top of that, and the knowledge is specific to the library.
- **Coverage that leaks.** Every query builder eventually encounters something it does not model: a CTE, a window function, an `ON CONFLICT` variant, a JSON path, a lateral join, a database-specific function. The generic escape hatch arrives quickly. Once a query mixes builder calls with raw fragments, you are reading two languages and the safety properties are only as good as the boundary you wrote. Dialect portability is the usual defense of the broad abstraction, but PostgreSQL-specific code is exactly where the abstraction gives way, and few applications ever switch engines.
- **Static types are not runtime validation.** A type-safe builder can prove that a call matches the types you declared. Types disappear at runtime. A request body still arrives as unknown data, and if the declared type has drifted from the database, the compiler will not tell you. Runtime validation has to live somewhere. Some ORMs validate query arguments or support result parsing; most leave input validation to you, which often means a separate schema that now has to stay in sync with the builder's types as well.
- **The repetitive parts stay yours.** A query builder builds expressions. It does not automatically know that a list endpoint needs optional filters, a sort allowlist, offset and limit, and a total count with the same filters. It does not batch-load a relation instead of issuing one query per parent. It does not put a page and its count in one round trip. Those were the parts we wrote again and again.

None of this makes query builders a mistake. The problem Gajus described was not that abstraction is bad; it was that a general-purpose builder gets picked by default for queries that are mostly static, and then has to grow until it approximates SQL anyway. A builder earns its place when queries really are assembled dynamically, when the shape of the query changes with the input.

That was the part of the argument I held on to: use raw SQL where it is clearer, and let a small layer own the dynamic composition. It is also why Slonik was an easy next step.

## The SQL-first detour

Slonik brought the essay's argument into a working client. A query is written as a `sql` tagged template:

```ts
const activeUsers = await connection.any(sql`
  select id, email, name
  from users
  where status = ${status} and age >= ${age}
`);
```

Interpolated values become bind parameters rather than pieces of SQL text. Identifier and list helpers cover the places where parameters are not allowed. Queries come back through methods with explicit result shapes, and Slonik's connection handling prevents a checked-out connection from being held open by accident. It also offers transactions, retries, interceptors, logging, and optional runtime validation of result rows through `sql.type()` and a result-parser interceptor.

At dzangolab (now Prefabs Tech) we became heavy Slonik users. We used it across projects and built [`@prefabs.tech/fastify-slonik`](https://github.com/prefabs-tech/fastify/tree/main/packages/slonik) in the [prefabs-tech/fastify](https://github.com/prefabs-tech/fastify) collection to fit it into our Fastify apps. That package handled connection setup and startup migrations, shipped base services and a SQL factory for generic CRUD, parsed API filters and sorting, and supported PostGIS `dwithin` filters. The SQL in our repositories looked like the SQL we would run in `psql`, and every user-supplied value reached the driver as a parameter.

What I valued was not any one feature. It was that the code never asked me to stop understanding the query. Reviewing a change meant reviewing SQL. Copying a failing query into a database console worked. Slonik's runtime result parsing was available for the cases where the database might not match the schema the code assumed.

Slonik is a client, though, and a client stops short of modeling your tables. It does not know that a user has a `status`, that a list endpoint might receive `?status=active&search=ada&page=2`, or that the page also needs a total. That work still lives above the client, and above the client is where it accumulated.

## The boilerplate comes back

A typical list endpoint needed an optional status filter, an optional search term, a sort chosen from a small allowlist, a limit and offset, and a count query using the same filters. Building that with Slonik fragments looked something like this:

```ts
const filters = [];
if (status) filters.push(sql.fragment`status = ${status}`);
if (search) filters.push(sql.fragment`name ilike ${`%${search}%`}`);

const where = filters.length
  ? sql.fragment`where ${sql.join(filters, sql.fragment` and `)}`
  : sql.fragment``;

const [rows, count] = await Promise.all([
  connection.any(sql`
    select id, email, name from users
    ${where}
    order by name
    limit ${limit} offset ${offset}
  `),
  connection.oneFirst(sql`
    select count(*) from users ${where}
  `),
]);
```

One endpoint is fine. Ten endpoints, each with a slightly different filter shape, sort order and count query, is not. Our SQL factory grew helpers for building filter fragments and sort fragments. The base service grew methods that wrapped the helpers for every table. That scaffolding was the boilerplate we kept maintaining.

The articles on death and gravity explain the underlying pattern better than I did at the time. [Why use an SQL query builder in the first place?](https://death.andgravity.com/query-builder-why) starts with a function whose six optional arguments produce sixty-four query variations. Concatenating strings can express them, but then formatting lives inside conditionals, reuse turns into copy-paste, and a pagination helper cannot inspect the sort terms it is meant to follow unless the query has a shape something can introspect. A small query object separates those concerns: conditionals add fragments, formatting happens once, and the query can be inspected and extended. The [follow-up article](https://death.andgravity.com/own-query-builder) walks through requirements and alternatives before writing a builder in 150 lines of Python. Its point is not that everyone should write their own builder; it is that a small one can be clearer than either a large one or hand-built strings, as long as it stays small and leaves plain SQL within reach.

The builder I wrote at dzangolab for that layer stayed close to SQL and covered the composition we kept repeating. It was not an ORM, and it was not PgBuddy. What it taught me was that the useful boundary is neither "always use a builder" nor "never write one". A client and a query layer are separate pieces, and the query layer should own only the repetition that justifies it.

## What postgres.js changed

After I left dzangolab, I started using [postgres.js](https://github.com/porsager/postgres) on new work and found it much nicer to work with than I expected. Its `sql` tag is already a small dynamic query builder. A value interpolation becomes a bound parameter. Another `sql` fragment inserts SQL. `sql("table")` quotes an identifier. A conditional filter is just a fragment:

```ts
const nameFilter = name ? sql`and name ilike ${`%${name}%`}` : sql``;

const rows = await sql`
  select id, email, name
  from users
  where status = ${status} ${nameFilter}
  order by created_at desc
  limit ${limit}
`;
```

What used to need a factory fits in a few expressions. Around that, postgres.js is a full client in a small package: connection pooling, transactions and savepoints, prepared statements, batching, cursors, streaming, `COPY`, and listen/notify are all part of it. The tagged template is the API, not a layer wrapped around a different query model.

It still does not know what a `user` is. It knows the SQL you handed it and trusts that your schema matches. Row types are declared or inferred per query; nothing validates an incoming request payload. There are no table objects, typed filters, relation loaders, or pagination helpers. That was the gap I wanted filled.

The query layers already available for postgres.js were larger than that gap. Drizzle, Kysely and Prisma each bring a schema model and their own query vocabulary, and usually a dialect abstraction or tooling around migrations and code generation. Drizzle and Kysely can use postgres.js as a driver; Prisma brings its own generated client and schema tooling. None of them is built around the tagged template the way PgBuddy is. They are good at what they do. They just were not the thin layer I was missing.

## Why PgBuddy exists

By the middle of 2026, writing SQL is cheap. PostgreSQL's documentation is thorough, its errors are specific, and LLM coding assistants can produce correct SQL for ordinary cases faster than I can look up builder methods. The expense has moved to the edges of the query: validating untrusted input before it becomes a write, keeping types aligned with the schema that validated it, composing optional filters without a pile of conditionals, loading relations without N+1 queries, and returning a page with its total in one round trip. Those are the tasks worth doing once.

I did not want a comprehensive query builder, so I set the boundary before building it. PgBuddy would make the common majority of application queries cleaner and hand me back SQL once the query gets interesting. It would take a runtime schema generated from PostgreSQL rather than one I maintain by hand, and use that single schema for validation and types. It would compile to postgres.js fragments, bind values, and own no connection. It would ship no schema language, no decorators, no migration engine, and no second process. And `db.sql` would always be one property away.

I built PgBuddy to that specification. It wraps the postgres.js instance you give it and adds one runtime schema per table:

```ts
import postgres from "postgres";
import { PgBuddyClient } from "pgbuddy";
// Generated from the PostgreSQL schema by Kanel or Yeti.
import { Users } from "./generated/schemas.js";

const sql = postgres(process.env.DATABASE_URL!);
const db = new PgBuddyClient(sql);

const users = db.table("users", Users);

const { rows, total } = await users
  .where((u) => u.status.eq("active").and(u.age.gte(18)))
  .orderBy((u) => u.created_at.desc())
  .skip(0)
  .take(25)
  .findManyAndCount();
```

`rows` is typed from the schema, and `total` is the filtered count from the same postgres.js batch. All of that is plain TypeScript, and the only generated file is the schema itself. Each `db.table()` call returns a typed table object whose query methods remember filters, projections, relations and counts as you chain them.

The generated schema, the callback and the postgres.js tag are the three pieces underneath everything else. First, where the schema comes from.

## PostgreSQL is the source of truth

PgBuddy has no schema language of its own. It does not ask you to describe tables in a TypeScript DSL, and it does not generate a client. Each table is built from an ordinary Zod object. What matters is where that object comes from: PostgreSQL.

The schema is a build artifact. There are two generators I use:

- [Kanel](https://github.com/kristiandupont/kanel) introspects a live PostgreSQL database and generates TypeScript types. With the [kanel-zod](https://github.com/kristiandupont/kanel/tree/main/packages/kanel-zod) hook it also emits Zod schemas straight from the database catalog. Its own description is "Source of truth: PostgreSQL".
- [Yeti](https://github.com/kiranojhanp/yeti) is a schema language project of mine. `yeti pull` can read an existing PostgreSQL database into a `.yeti` schema, `yeti types --zod` turns that schema into Zod, and `yeti generate` emits the PostgreSQL DDL when you want to work schema-first.

Either generator produces a Zod object that drops straight into `db.table()`. The examples here use the names Yeti emits (`Users`, `Posts`); Kanel's default names are camelCase and configurable.

```bash
# Kanel: introspect PostgreSQL with kanel-zod in the generator hooks
npx kanel

# Yeti: from a .yeti schema, or after `yeti pull` from an existing database
yeti types schema.yeti --zod -o schemas.ts
```

The workflow is: migrations change PostgreSQL, a generator reads PostgreSQL, and PgBuddy consumes the generated schema. The database is the source of truth, not a second definition in the repository.

That is also what makes the workflow deterministic. Given the same PostgreSQL schema and the same generator configuration, the generated Zod is the same every time: same columns, same types, same nullability, same enums. Nobody on the team transcribes a column by hand, and I do not ask an LLM to invent or update the schema. When a migration adds a column or changes an enum, I regenerate, and the validator and types move together. A schema change is reviewed as a codegen diff against the database.

This is where PgBuddy has a real advantage over Drizzle and Kysely for the way I work. Both are good libraries, but both put a schema or type layer inside the application. Drizzle asks you to define tables in TypeScript and builds from that schema; Kysely asks you to describe the database in TypeScript interfaces. Either can be generated or introspected, but the result is still a tool-shaped layer that lives alongside the database, and in Kysely's case it is compile-time only. Runtime validation is a separate concern. PgBuddy has no schema of its own to drift. Its runtime validator and its type source are the same Zod object, generated from PostgreSQL. Every create, update and upsert goes through it.

A generated Kysely interface can be wrong at runtime and nobody will know until a query misbehaves. For a PostgreSQL-first TypeScript project, I would rather the generated artifact be the thing that both types the query and checks the data. That is the PgBuddy arrangement: one source, PostgreSQL; one generated schema; no hand-written types to keep in sync and no model guessing what the table looks like.

## Validation comes first

`db.table("users", Users)` requires a runtime schema because TypeScript cannot do the job alone. An interface disappears at the point where a request body arrives. It cannot reject an extra key or turn a string into a date. The generated Zod schema is that runtime check, and Zod is the default schema library. Column types, nullability and enums come straight from PostgreSQL through the generator. A plain `z.object` strips unknown keys; a strict object rejects them. Database-generated columns need to be optional in the schema if writes will omit them, and PgBuddy omits `undefined` values so defaults apply.

`create`, `createMany`, `update` and `upsert` parse their payloads through the schema before any SQL is built. Invalid input fails with a `QueryError` carrying code `INVALID_DATA`. The query shape is checked against the schema too: columns in projections, sort terms, group keys, cursors and unique lookups must exist, and unknown ones throw before they reach SQL. Pagination is bounded as well: `take` is capped at 10,000 rows by default through `maxTake`, with optional `maxSkip` and `defaultTake` guards for offset pagination. A table can map schema fields to differently named database columns with `columnMap`, or encode and decode individual values with `columnCodecs`. The mapping applies across reads, writes, filters, ordering, cursors, aggregates and grouping; codecs serialize values on the way into and out of queries, and relations can declare their own mapping and codecs.

Runtime checking of filter values depends on how you write the filter. Values passed through the free predicate helpers, such as `where(eq("age", value))`, are parsed against the field schema. Column methods inside typed callbacks, such as `u.age.gte(value)`, are trusted by their TypeScript types and skip the extra Zod pass; the benchmark documentation calls out this fast path. Treat that as a type guarantee rather than a runtime boundary. If filter values come straight from untrusted input, validate them first, or use a helper form that checks them.

Two boundaries are worth stating plainly.

First, PgBuddy validates input, not result rows. Result types are inferred from the schema. Regenerating after every migration keeps that schema current; if a stale schema is used, PgBuddy will not catch the mismatch on the way out. Slonik's result parsing exists for exactly that failure mode, and it is a fair reason to prefer Slonik when database drift is the risk you care most about. PgBuddy's guarantee is narrower: writes are parsed against the contract, the query is built from schema fields, and result types describe what that schema expects. It does not check the database against the schema at runtime.

Second, schema validation is not authorization. Writes include every key they receive that is not `undefined`. A table schema describes columns, not which ones a particular user is allowed to set. If `role` or `status` is in the schema, a request body containing it will pass validation. Never pass an unvalidated request body to a write; use a narrower schema for the request, or set `allowedColumns` on the table or client to restrict write keys. The same rule applies to raw SQL helpers: `whereRaw`, `orderByRaw`, `joinSql`, `db.sql`, `prepare` and `batchSQL` are for trusted SQL only.

For a validator other than Zod, one adapter can be configured on the client:

```ts
import { valibotValidator } from "pgbuddy/adapters/valibot";

const db = new PgBuddyClient(sql, { adapter: valibotValidator });
```

Valibot, Yup and custom adapters cover core CRUD, computed projections, `omit` and adapter relations. Zod remains required for joins, grouping, aggregates and standard relations; the adapters do not have full parity. Keeping that line visible is better than pretending a smaller adapter supports the entire query surface.

## How typed callbacks become SQL

The query surface is a chain of typed callbacks. A fuller version of the earlier query looks like this:

```ts
const page = await users
  .where((u) => u.status.eq("active").and(u.age.gte(18)))
  .whereIf(search, (u, value) => u.name.icontains(value))
  .orderBy((u) => [u.status, u.created_at.desc()])
  .skip(20)
  .take(10)
  .select((u) => ({ id: u.id, email: u.email }))
  .findMany();
```

The row variable, `u` in these examples, is not a real row. It is a proxy created from the schema's field names. Reading `u.status` returns a column handle. Calling `.eq("active")` returns a predicate node. `.and(...)` joins two nodes, and returning that tree hands it to the query builder. TypeScript knows the type of every column through the same schema, so `u.status.eq("pending")` fails to compile, `u.age.gte("18")` fails, and the result of `select` knows the keys and value types it projected. The names used throughout the documentation (`u` for a source row, `g` for a group proxy, `r` for a projected result, `a` for a whole-table aggregate proxy) tell a reader which row shape a callback receives; the runtime does not care what you name the parameter.

The runtime does care about a few rules:

- Repeated `.where()` calls combine with `AND`.
- `.and()` exists only on an AND chain and `.or()` only on an OR chain. Mixing them fails at the type level, and the runtime throws a `QueryError` with code `INVALID_WHERE` if the types are bypassed. Group mixed logic explicitly with `or(a.and(b), c)`.
- Boolean columns are never bare predicates. Use `.isTrue()` or `.isFalse()`. That keeps JavaScript truthiness out of SQL's three-valued logic.
- `whereIf(value, fn)` skips only `undefined`. `0` and `""` are real filters. If a skipped condition leaves an `update` or `delete` with no `where`, the query is rejected with `NO_CONDITIONS`.
- Columns and predicates created inside a `where` callback have to end up in the returned expression. The callback runs inside a scope that records what was created; an unused handle or a stray `u.active && u.age.gte(18)` throws instead of silently dropping a condition or returning a column object where a predicate was expected.

After validation, compiling the tree is mostly delegation. Column names pass through schema checks and `columnMap`. Values pass through codecs if any and become postgres.js parameters. Identifiers go through postgres.js's identifier escaping. Operators, directions and lock modes come from fixed sets in the library rather than from arbitrary strings. No user value is interpolated into SQL text.

The builder also makes clause order explicit. For an ungrouped query the order is `join`, `where`, `orderBy`, `skip`/`take`, `select`, terminal. For a grouped query it is `join`, `where`, `groupBy`, `select`, `having`, `orderBy`, terminal. Sorting before projection in an ungrouped query lets `orderBy` refer to source columns that `select` does not return. Projecting before `having` and grouped `orderBy` lets those clauses refer to the names the projection gave them. PostgreSQL does not accept output aliases in `HAVING`, so PgBuddy inlines the selected aggregate expressions there.

The result is inspectable before execution:

```ts
users
  .where((u) => u.status.eq("active").and(u.age.gte(18)))
  .orderBy((u) => u.created_at.desc())
  .take(25)
  .select((u) => ({ id: u.id, email: u.email }))
  .toSQL();
```

```sql
SELECT "id" AS "id", "email" AS "email"
FROM "users"
WHERE "status" = $1 AND "age" >= $2
ORDER BY "created_at" DESC
LIMIT $3
```

`toSQL()` returns that SQL text and a separate parameter array, `["active", 18, 25]`, without opening a connection. Typed callbacks are the only query style; the earlier builder-style forms are gone. The surface is smaller as a result.

## Relations, joins, and grouped aggregates

The harder half of SQL is not `WHERE`; it is combining rows. PgBuddy covers the common combinations and leaves the rest to raw SQL.

A relation is configured once on the parent table with the child table, schema, local key, foreign key and cardinality. `include` loads it in batched queries, and `withCount` adds a count without loading the rows. Refinements use the same filter, sort, limit and projection helpers as a top-level query:

```ts
const users = db.table("users", Users, {
  relations: {
    posts: {
      table: "posts",
      schema: Posts,
      localKey: "id",
      foreignKey: "user_id",
      relation: "many",
    },
  },
});

const authors = await users
  .include("posts", (posts) =>
    posts
      .where((p) => p.published.isTrue())
      .orderBy((p) => p.id.desc())
      .take(5)
      .select((p) => ({ id: p.id, title: p.title }))
  )
  .withCount("posts")
  .findMany();
```

Both are read-only and available on the `find*` methods. If a projection leaves out the parent keys a relation needs, the loader adds them for the query and removes them from the result afterward, so `select` stays the shape you asked for. The loader avoids N+1 queries: it collects the distinct parent keys, fetches all related rows in one query per relation, then buckets them by key in JavaScript and recurses for nested includes. For a single key it sends `foreignKey = ANY($1)`. Composite keys use a tuple `IN` list. A limited refinement such as `take(5)` per parent uses `row_number() OVER (PARTITION BY ...)` so the database returns only that many children per parent. A many-to-many relation adds a `through` junction and joins across it. `withCount` runs a grouped count for the same parent keys and adds `<name>_count` to each row.

Relation filters use the same vocabulary without loading anything:

```ts
await users.where((u) => u.posts.any((p) => p.published.isTrue())).findMany();
await users.where((u) => u.posts.none((p) => p.flagged.isTrue())).findMany();
await users.where((u) => u.posts.all((p) => p.published.isTrue())).findMany();
```

`any`, `none` and `all` lower to `EXISTS` and `NOT EXISTS`. `all` compiles with `IS NOT TRUE`, so a `NULL` result does not satisfy the predicate. Like SQL, `all` is true when there are no related rows at all.

Joins are deliberately narrow. `innerJoin`, `leftJoin`, `rightJoin` and `fullJoin` take a table object and a callback whose destructured argument carries the table names as aliases. Chaining joins extends that scope; duplicate table names and self-joins require `.as()`. Without `select`, a join returns the nested right-side row. With `select`, it returns a flat projection whose nullability follows the join mode and schema:

```ts
const rows = await users
  .leftJoin(posts, ({ users, posts }) => users.id.eq(posts.user_id))
  .select(({ users, posts }) => ({ userId: users.id, title: posts.title }))
  .findMany();
// Array<{ userId: number; title: string | null }>
```

Compound `ON` conditions use `and` and `or`, and raw conditions use the standalone `joinSql` tag. A general join tree is not modeled; that is a `db.sql` problem.

Grouping projects first, then filters and orders by projected names:

```ts
const revenueByStatus = await orders
  .where((o) => o.status.ne("cancelled"))
  .groupBy((o) => o.status)
  .select((g) => ({
    status: g.key,
    count: g.count(),
    revenue: g.sum((o) => o.total),
  }))
  .having((r) => r.count.gt(1))
  .orderBy((r) => r.revenue.desc())
  .findMany();
```

Aggregates keep their real database return types instead of being flattened to `number`. `count()` and `countDistinct()` are numbers and check the safe integer limit; `countBig()` is a `bigint`. `sum()` returns a string for every numeric column because PostgreSQL numeric values do not fit reliably in a JavaScript number. `sumInt()` accepts only integer or bigint schemas, is checked while the query is built, and returns a `bigint`; on a nullable column the result is `bigint | null`. `avg()` returns a string, and `min()` and `max()` return the selected column's type. Whole-table aggregates use the same idea with an aggregate proxy, as in `users.aggregate((a) => ({ count: a.count(), totalAge: a.sumInt((u) => u.age) }))`. Counts are never null; other aggregates over zero rows are nullable because SQL makes them so.

## Batching, prepared plans, and transactions

Most query helpers stop at one query per call. PgBuddy's terminal methods such as `findMany` and `count` are deferred: awaiting one runs it, but `db.batch([...])` can collect them without executing any and send them as one postgres.js batch:

```ts
const [active, inactiveCount] = await db.batch([
  users.where((u) => u.status.eq("active")).findMany(),
  users.where((u) => u.status.eq("inactive")).count(),
]);
```

postgres.js sends the batch in one round trip and wraps it in one implicit transaction. `findManyAndCount()` uses the same mechanism to fetch a page and its filtered total together; the total ignores `skip` and `take`. `findManyInfinite()` builds on keyset pagination and returns `rows`, `nextCursor` and `hasMore` for forward or backward paging. Streaming reads use `stream(batchSize)` with cancellation through an `AbortSignal`.

Prepared execution is available from the same builder. `prepare()` freezes the current SELECT into a reusable statement. If a query needs different values each time, put `db.param<number>("id")` in the predicate and call `prepareParams<{ id: number }>()`; PgBuddy builds the SQL once and rebinds the named values on each call. `db.prepare(text)` and `db.batchSQL([...])` cover prepared or batched raw SQL. `explain()` returns a plan, and `explain({ analyze: true })` executes the query for real statistics.

Transactions wrap postgres.js's `begin`, with options for isolation level, read-only and deferrable modes. Nested transactions use savepoints. Retries are opt-in: give `retry` a maximum, delay, backoff and SQLSTATE list, defaulting to serialization failures and deadlocks, and PgBuddy reruns the callback from the beginning. The callback has to be safe to repeat.

```ts
await db.transaction(
  async (tx) => {
    const users = tx.table("users", Users);
    const posts = tx.table("posts", Posts);

    const user = await users.create({ email, name, status: "active" });
    await posts.create({
      user_id: user.id!,
      title: "Hello",
      body: null,
      published: true,
    });
  },
  {
    isolationLevel: "serializable",
    retry: { max: 3, delayMs: 25, on: ["40001", "40P01"] },
  },
);
```

Inside the callback, `tx` is a `PgBuddyClient` bound to the transaction connection and carrying the same schema options, column maps, codecs and validator adapter. Outside a transaction, PgBuddy never opens or closes a connection. One client wraps one `sql` instance, and closing the pool is yours.

## Where PgBuddy stops

Small is only useful if the line is deliberate. I chose PgBuddy's limits when I built it: cover the common majority cleanly, then stop so the caller can use raw SQL. PgBuddy does not do:

- **Migrations, introspection or schema generation.** Those live outside the library: migrations change PostgreSQL, Kanel or Yeti generate the Zod schema from it, and PgBuddy consumes the result. It validates input rather than parsing query results.
- **A schema toolkit.** Views, enums, domains, row-level security policies, generated columns and constraints are not modeled as schema metadata. Keep them in SQL migrations.
- **Relation writes.** `include` is read-only. Write one table at a time, or use a transaction with `db.sql` for a graph of changes.
- **CTEs, window functions, set operations, recursive queries or general join trees.** These are SQL-shaped problems. Use `db.sql`, or the expression and raw helpers such as `whereRaw`, `orderByRaw`, `groupByExpr` and `joinSql`.
- **Plain TypeScript tables.** A runtime schema is required because a type alone cannot validate input. That schema can be generated, but it still has to exist at runtime.
- **Adapter parity.** Valibot, Yup and custom adapters cover core CRUD and adapter relations; joins, grouping, aggregates and standard relations stay Zod-only.
- **Relation hydration in prepared or streamed execution.** Use `findMany` with includes when relations are needed.
- **Any database other than PostgreSQL.** PgBuddy wraps postgres.js and does not pretend to be dialect-neutral.

That list is longer than the feature list, and that is fair. Everything on it belongs in migrations, in a generated schema, in raw SQL, or at a boundary of the current adapters. Sending someone to `db.sql` costs almost nothing now. A half-modeled window function or RLS policy costs a lot.

## PgBuddy vs Slonik

Slonik is the closest thing PgBuddy has to an ancestor, and the comparison I get asked about most. Both keep SQL visible and parameterized, target PostgreSQL specifically, and prefer tagged template fragments over a dialect-neutral abstract syntax. The difference is what each one owns.

- **Client versus layer.** Slonik is a full PostgreSQL client. It manages connections and pool safety on top of node-postgres, handles transactions, exposes interceptors and logging, and provides result methods such as `any` and `one`. PgBuddy never opens a connection. It wraps the postgres.js `Sql` instance you configured, and `db.sql` leaves every postgres.js feature available. If you are choosing a client today, Slonik and postgres.js are the alternatives. PgBuddy only enters the picture after postgres.js.
- **Runtime validation of results versus inputs.** Slonik can parse result rows against Zod schemas with `sql.type()` and a result-parser interceptor, catching a database that has drifted from what the code expects. PgBuddy parses writes against a Zod schema generated from PostgreSQL, checks query columns against it, and derives types from it, but the column methods inside typed callbacks trust their types rather than re-parsing values at runtime, and result rows are not parsed at all. They guard different edges. If database drift or untrusted query results are your main concern, Slonik is the stronger choice.
- **What gets modeled.** Slonik gives you a client and fragment helpers, then leaves query construction to you; that is where the boilerplate came back for us at dzangolab. PgBuddy models tables, CRUD, typed filters, sorting, pagination with counts, relations, narrow joins, grouped aggregates, batches, prepared plans and transaction retries. It stops before SQL features a small helper cannot model cleanly.
- **Maturity.** Slonik has years of production use, a broad ecosystem and interceptors for logging and tracing. PgBuddy's first public release was January 2025, so it is younger. If you want a proven client with all the operational machinery around it, Slonik is the safer default. If you already use postgres.js and want typed, validated helpers on top, PgBuddy is doing a different job.

When is Slonik the better fit? If you are starting a SQL-first project, want runtime result validation, and do not need field-level query helpers, Slonik still holds up. It was the right client for us at dzangolab, and the plugin we built around it was a serious bet on that style. I built PgBuddy later, on the postgres.js side of the same philosophy.

## PgBuddy compared with the other builders

Against Kysely, Drizzle and Prisma, the difference is scope, and underneath the scope is a difference in where the schema lives. All three are established projects with larger teams, documentation and ecosystems. Here is how they compare on the point that matters most in this setup: what owns the definition of the database.

| | Where schema and types come from | Runtime validation | What it gives you |
|---|---|---|---|
| **Raw postgres.js** | None; you declare row types per query | None | SQL client with tagged templates and dynamic fragments |
| **Slonik** | Hand-written query types; optional Zod result schemas with `sql.type()` | Result rows only | SQL-first client on node-postgres |
| **Kysely** | TypeScript interfaces you write, or generated types | None | Type-safe query builder across dialects |
| **Drizzle** | TypeScript schema you maintain, or pull from a database and then maintain | Left to your own layer | Schema toolkit with migrations and a query builder |
| **Prisma** | Prisma schema DSL and a generated client | Query arguments; domain rules are yours | Full ORM with schema tooling |
| **PgBuddy** | Zod generated from PostgreSQL with Kanel or Yeti | Writes parsed against that schema; callback values trusted by types; results not parsed | Validation-first helpers on postgres.js |

Read the second column. In Kysely and Drizzle the application owns a schema or type layer. With Kysely there is no runtime schema at all; the generated or hand-written interfaces vanish when the code runs. If a request body carries a string where an integer belongs, or a column changed without the interface being updated, the query builder has no runtime check to make. Drizzle does model its schema at runtime for query generation, but it is still a schema you maintain in TypeScript, and validating API input needs another schema or layer unless you wire one in. Prisma validates query arguments against its own schema, which is again a schema defined inside the tool.

In PgBuddy there is no application-owned schema layer. PostgreSQL owns the schema. Kanel or Yeti turns it into a Zod object; that object is both the runtime validator for writes and the source of every type in PgBuddy's query APIs. It is deterministic and regenerable. There is no Drizzle table definition to update, no Kysely interface to edit, no second Zod schema to keep aligned, and no LLM in the loop choosing what the tables look like. When the database changes, one command regenerates the schema and a diff shows exactly what changed.

Kanel can generate Kysely types too, and Drizzle can introspect an existing database, so generators are not unique to PgBuddy. The difference is what gets generated. For Kysely the output is compile-time types only. For Drizzle it feeds a larger toolkit that still owns schema and migration logic in TypeScript. PgBuddy consumes a generated runtime schema that provides both validation for writes and the type source for queries, and its query helper is small enough to sit on the postgres.js instance you already chose. That is why I think the PgBuddy arrangement is better for a PostgreSQL-first TypeScript project: the database stays the source of truth and the query layer stays disposable.

That does not make Kysely, Drizzle or Prisma bad choices. Kysely and Drizzle model far more SQL than PgBuddy does; if you need multiple dialects, Drizzle's migrations or Prisma's studio and generated client, they cover ground PgBuddy does not. The trade-off is the one above: you adopt a schema layer inside your application. For projects where PostgreSQL is the source of truth and the schema can be generated, I would rather not own that layer.

## The numbers

Scope differences matter more than microbenchmarks, but it is still worth knowing what the layer costs. PgBuddy's benchmark compares the same filtered, ordered, limited read through raw postgres.js, PgBuddy's callback API, Kysely and Drizzle:

```sql
SELECT id, email, status, age, created_at
FROM bench_users
WHERE status = 'active' AND age >= 40
ORDER BY created_at DESC
LIMIT 25
```

The table has 20,000 rows and an index on `(status, age, created_at DESC)`. Every implementation shares the same postgres.js connection and dataset, and the script verifies they return the same row IDs before timing. Eight alternating-order rounds of two seconds per task, with 500 ms warmup, ran against in-process PGlite on an Apple M1 machine with Bun. The table reports the median of the rounds.

| Implementation | Median latency | Median throughput |
|---|---:|---:|
| Raw postgres.js | 0.468 ms | 2,137 ops/s |
| PgBuddy callbacks | 0.507 ms | 1,972 ops/s |
| Kysely | 0.501 ms | 1,999 ops/s |
| Drizzle ORM | 0.750 ms | 1,334 ops/s |

In this run, PgBuddy's callback path was about 8.4% above raw postgres.js, Kysely was about 7.0% above, and Drizzle was about 60% above. PgBuddy and Kysely are close enough here to call a tie. A build-only loop that evaluates callbacks and assembles SQL without executing it measured roughly 7 µs per query, around 1.5% of the 0.5 ms in-process round trip. The generated SQL is the same as the raw query.

Read those numbers as a shape, not a verdict. PGlite runs in-process, which removes network and socket latency and exaggerates the cost of the query layer. Against a remote PostgreSQL server, database and network time will dominate these differences. The benchmark covers one read shape, on one connection, sequentially, in a warm steady state. It does not measure writes, counts, relations, batching, cold starts, memory or bundle size. A single run also varies.[^deferred]

[^deferred]: Raw postgres.js has no equivalent to PgBuddy's deferred terminal contract, which lets `db.batch()` collect pending queries before execution. The benchmark README notes that the remaining gap to raw postgres.js is mostly that contract and result plumbing, not just SQL assembly.

The result I care about is that, for the common query shape the helper targets, it is within single-digit percent of raw postgres.js, in line with Kysely, and query construction is a trace of the round trip. That leaves validation, type inference and the query surface as the things to judge it on, which is where the earlier differences are.

## The distribution argument

Numbers aside, SQL won the distribution argument a long time ago. It is the language DBAs read, the one in PostgreSQL's documentation, and the one nearly every developer and coding assistant knows. Whatever a query layer adds, the SQL underneath still has to be something someone can read and run in `psql` when an index is missing or a plan goes wrong. A builder that makes you translate back into its vocabulary before you can understand the query makes debugging harder for everyone, including the model you ask for help at 2 a.m.

In 2026 that training-data point is practical rather than theoretical. LLM coding assistants write SQL well because they have seen an enormous amount of it. They are much less reliable with the API of a small, newer query layer, and every method they invent is something you have to check. That is an argument for a small surface over a clever one: the smaller the helper, the more of the problem stays expressed in the language your tools understand best. It is also why PgBuddy's escape hatch is `db.sql`, the same template tag the rest of the project already uses, rather than a separate raw-query API.

The same rule applies to the schema. I am happy to let a coding assistant help write a SQL query; I do not want it deciding the shape of a table. Kanel or Yeti generates the Zod schema from PostgreSQL deterministically, so the contract is not a model's guess. Same migrations in, same schema and types out, with no one transcribing columns by hand.

Distribution matters in smaller ways too. PgBuddy has no runtime dependencies of its own: you already own postgres.js and a validator, and Valibot and Yup are optional peers. PgBuddy itself is published as built files with no CLI, no code generator, no build plugin and no required project structure; schema generation belongs to Kanel or Yeti. In an existing postgres.js codebase you can add one table, move one endpoint onto typed callbacks and leave the rest alone. If you later remove PgBuddy, the raw `db.sql` queries are already postgres.js queries, and the rest is ordinary SQL.

Put together, my decision rules are:

- **Existing postgres.js app with repeated CRUD and list endpoints:** generate Zod schemas from PostgreSQL with Kanel or Yeti and add PgBuddy where the repetition is. Keep complex reports, CTEs and window functions in `db.sql`.
- **New TypeScript project on PostgreSQL with a small team or heavy AI assistance:** start from the database. Manage PostgreSQL with migrations, generate the Zod schemas, use PgBuddy for ordinary queries, and write raw SQL when a query stops being ordinary.
- **SQL-first team that wants runtime result parsing and a full client:** Slonik is the better fit. PgBuddy parses write inputs on a postgres.js instance; it is not a Slonik plugin.
- **A product that needs multiple database dialects, a TypeScript-first schema layer or a complete ORM:** Drizzle, Kysely, Prisma or another established tool. PgBuddy is PostgreSQL-only, takes its schema from the database rather than owning one, and does not want to be that.
- **A handful of queries, or mostly complex SQL:** raw postgres.js. You do not need another layer for ten static queries.
- **If you want validation-first helpers and deterministic generated schemas with PostgreSQL as the source of truth:** that is PgBuddy.

I put PgBuddy in the middle on purpose. It is not the best tool for complex SQL, multi-dialect support, or teams that want one framework to own schema, migrations and queries. It is for the large set of applications where PostgreSQL is the source of truth, the schemas are generated, most database code is ordinary single-table reads, writes, counts, pages and a few relations, and the rest deserves to be written in SQL.

## What it comes down to

The argument has a neat shape now. Gajus was right that most query builders make you learn a second language for queries SQL already handles. The boilerplate at dzangolab showed that raw SQL alone does not give you composition for the dynamic parts. postgres.js showed that dynamic fragments can be pleasant enough that you do not need a big framework around them. And 2026 added the last piece: when writing SQL is cheap, a query layer only has to own the common paths and the validation boundary before handing you back to the database. The schema itself should come from the database, not from a second hand-written model or a model's guess.

I built PgBuddy around that balance, with its scope set deliberately. A Zod schema generated from PostgreSQL by Kanel or Yeti is the single deterministic source of validation and types; PgBuddy has no schema language of its own to drift. Typed callbacks turn filters, sorting, pages, relations, joins and aggregates into readable TypeScript and compile to parameterized postgres.js fragments. The rest, including schema metadata, CTEs, window functions, recursive queries and arbitrary join trees, belongs in migrations or raw SQL. Writing that SQL is not a failure mode anymore; it is the part of the plan that keeps the helper small.

To try it, install it beside the driver you already need:

```bash
npm install pgbuddy postgres zod
```

The [readme](https://github.com/kiranojhanp/pgbuddy#readme) has the full tour, the [query API design](https://github.com/kiranojhanp/pgbuddy/blob/master/docs/design/query-dx.md) documents the callback syntax and semantics, the [roadmap](https://github.com/kiranojhanp/pgbuddy/blob/master/docs/roadmap.md) lists what is deliberately out of scope, and the [benchmark README](https://github.com/kiranojhanp/pgbuddy/blob/master/bench/README.md) has the full method and numbers. When a query gets interesting, use `db.sql`. That is what the middle layer is for.
