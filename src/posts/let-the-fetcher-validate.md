---
title: "Let the Fetcher Validate"
date: 2026-10-14
draft: false
summary: "TypeScript ends where the network begins, so every response is untyped until something checks it. Put runtime validation at the boundary, in the fetcher or the RPC layer, and share one Zod schema between server and client for end-to-end types and a runtime guarantee. Prapti makes the fetch side a thin wrapper over native fetch."
---

Here is the most expensive line of TypeScript in most applications:

```ts
const data = await response.json();
```

It compiles. It has a type. The type is `any`.

TypeScript has no idea what the server sent. It does not see the contract, the database, the proxy, or the deploy that happened five minutes ago. It knows the type you said the response would be; write `as User` and it believes you. At runtime, the value is whatever bytes arrived. A field got renamed. A column became nullable. A numeric came back as a string. The error branch returned `{ error: "..." }` and your code reads `data.items` as `undefined`. None of it fails at `response.json()`. It fails later, in a component or a calculation where the real cause is no longer visible, and the bug report points at the screen instead of the boundary.

The usual answer is to add validation. The mistake is where.

## Where validation usually goes

Most codebases put runtime checks in one of three places.

The first is at every call site: fetch, parse, then use. `const user = UserSchema.parse(await response.json())` works, and it is better than casting. But the check is now a step someone has to remember on every request. The compiler cannot tell a validated response from an unvalidated one, so one forgotten `.parse()` turns the type back into a lie. Error handling gets copied around. JSON serialization and header handling get reimplemented per API module. The contract lives everywhere and nowhere.

The second is only on the server. The route validates the request body, maybe the response too, and the client trusts the server. That protects the database from malformed input. It does not protect the browser from a server bug, a partial deploy, an old client, or a proxy in between. The server having a runtime check does not give the client one.

The third is nowhere, with types as the only guard: an interface written by hand, an `as SomeType` after `response.json()`, or a generic parameter on a client that was never backed by a check. This is the most common version and the most expensive, because it produces code that looks safe in the editor and fails in production.

None of these puts the check at the one place every request and response passes through.

## Put the check at the boundary

If you take one sentence from this post, take this one: runtime validation belongs in the fetcher or the RPC layer, not in the components and handlers that consume the data.

Every value that crosses between your application and another process crosses a boundary. On the web that boundary is usually `fetch`. In an RPC setup it is the procedure call. The boundary is the only layer that sees both the bytes and the TypeScript type, and it is the right place to enforce the contract.

A boundary that owns validation checks four things:

- the request body before it leaves the client
- the request headers before they are sent
- the response body before application code reads it
- the response headers before code relies on them

It checks them with the same schema that defines the type. That gives two guarantees from one definition. At compile time, the type is inferred from the schema, so it cannot drift from what is validated. At runtime, the schema parses the actual value, so the type is true for the data in hand. Not "we declared it and hope"; checked.

The other half of end-to-end is sharing that schema. If the server defines one contract and the client writes another, they drift, and you are back to trusting a hand-written interface. If both import the same schema file, a change updates both sides, and a mismatch fails in front of you: at compile time when the types are used, and at runtime at the boundary when data arrives. That is what end-to-end type safety should mean. The type does not stop at the network edge because there is nothing on the other side to enforce it; the schema travels as code and both edges parse with it.

There is a security point hiding in that paragraph. A client-side fetcher check is not a security control. Anyone can call your API with curl. The server must validate its input too. But the two jobs are different: the server enforces the contract against untrusted callers, while the fetcher enforces it on trusted application code so invalid responses never spread. Sharing one schema means both jobs use one definition.

## Where the schema comes from

A shared schema only helps if it is the source of truth rather than one more hand-written file to keep in sync. For a PostgreSQL application, you do not need to write it by hand. Two generators I use produce Zod directly from the database:

- [Kanel](https://github.com/kristiandupont/kanel) introspects a live PostgreSQL database. Its [`kanel-zod`](https://github.com/kristiandupont/kanel/tree/main/packages/kanel-zod) extension emits Zod schemas through the `generateZodSchemas` pre-render hook.
- [Yeti](https://github.com/kiranojhanp/yeti), my schema language project, can pull an existing PostgreSQL database into a `.yeti` schema and emit Zod from it. It can also go the other way, generating PostgreSQL DDL when you prefer to work schema-first.

```bash
# Kanel, with generateZodSchemas configured in .kanelrc.js
npx kanel

# Yeti: pull the database once, then generate Zod
yeti pull --dialect postgres --url "$DATABASE_URL" --schema public -o schema.yeti
yeti types schema.yeti --zod -o schemas.ts
```

Given the same database and generator configuration, the generated schema is deterministic: same columns, types, nullability and enums. A migration changes PostgreSQL, you regenerate, and a diff shows exactly what changed. I wrote the longer argument for this database-as-source-of-truth workflow in [You Probably Don’t Need an ORM in 2026](/writing/you-probably-dont-need-an-orm-in-2026/); the same generated schemas that validate PgBuddy writes work as the contract shared between your server and your fetcher.

Generated row schemas are the starting point, not the whole API contract. A table has columns the client should never receive (`password_hash`, internal flags) and columns it should not be allowed to set (`role`, `created_at`). Narrow the generated object into the schemas each endpoint actually accepts and returns:

```ts
// Regenerated by Kanel or Yeti after every migration; do not edit by hand.
import { z } from "zod";
import { Users } from "./generated/schemas";

// Shared by the server route and the browser fetcher.
export const UserSchema = Users.pick({
  id: true,
  name: true,
  email: true,
});

export const CreateUserSchema = UserSchema.omit({ id: true });

export type User = z.infer<typeof UserSchema>;
```

Now there is one definition of a user crossing the wire. The server validates incoming writes with `CreateUserSchema` and returns `UserSchema`. The fetcher validates `CreateUserSchema` before sending and `UserSchema` after receiving. TypeScript gets `User` from the same object. A column renamed in a migration becomes a schema change, and both sides see it at the next regeneration instead of discovering it from a production bug.

Zod's `.pick()`, `.omit()`, `.partial()` and `.extend()` compose these contracts the way TypeScript utility types compose types, except each result is also a runtime validator. When a schema transforms a value, the inferred type follows the transformed output: a timestamp field declared with `z.coerce.date()` means downstream code receives a `Date`, not a string.

Two practical notes about generated schemas. Table schemas describe the database, not the wire: dates or bigints may arrive as strings over JSON, so use transforms or a serializer such as `superjson` to make the schema match what actually crosses the network. And narrowing is also your redaction step. Returning the full generated row schema from an endpoint is how internal fields can end up in API responses and types.

## Let the fetcher validate

For a REST call, the fetcher is that boundary. In plain fetch, validation ends up beside the call, and every call reimplements it:

```ts
const response = await fetch("/api/users/1");
const data: unknown = await response.json();
const user = UserSchema.parse(data);
```

I built [Prapti](https://github.com/kiranojhanp/prapti) to make the fetcher the place where that validation happens. The same call declares schemas in a `validate` block:

```ts
import { prapti } from "prapti";
import { zodAdapter } from "prapti/adapters/zod";
import { UserSchema } from "./contract";

const { fetch } = prapti(zodAdapter);

const response = await fetch("/api/users/1", {
  validate: {
    response: { body: UserSchema },
  },
});

const user = await response.json();
// { id: number; name: string; email: string }
```

It is still fetch. The same URL, the same options, the same `Response` methods. The `validate` block is the contract at the call site. `response` is a `ValidatedResponse` that extends `Response`, so `ok`, `status`, `headers`, `text()`, `blob()` and the rest behave as they always have, and `url`, `redirected` and `type` are preserved. If you call `fetch` without `validate`, it behaves like native fetch. You set the wrapper up once, then opt in call by call.

A POST validates both directions:

```ts
const response = await fetch("/api/users", {
  method: "POST",
  body: { name: "Ada", email: "ada@example.com" },
  validate: {
    request: { body: CreateUserSchema },
    response: { body: UserSchema },
  },
});

const user = await response.json();
```

The request body is checked before anything is sent. If `name` is missing or the wrong type, the call throws before the network sees it. Plain objects are serialized as JSON and `Content-Type` is set for you unless you provided one. The parsed output is what gets sent, so transforms such as trimming or coercion happen at the boundary. The response body is parsed and validated when `response.json()` is called, and what comes back is the schema's output, typed from the schema. If the server returns a field with the wrong type or omits one, the failure happens right there, with the call's URL and method on the error.

Headers work the same way. Request header schemas validate what is sent; response header schemas give you a typed object through `response.validatedHeaders`:

```ts
const RateLimitHeaders = z.object({
  "x-rate-limit-remaining": z.string().transform(Number).pipe(z.number()),
});

const response = await fetch("/api/users", {
  headers: { Authorization: `Bearer ${token}` },
  validate: {
    request: {
      headers: z.object({ authorization: z.string().startsWith("Bearer ") }),
    },
    response: { headers: RateLimitHeaders },
  },
});

const remaining = response.validatedHeaders["x-rate-limit-remaining"];
// number
```

Header keys are normalized to lowercase, so schemas use lowercase names. Request header validation preserves your other headers by default; `headerValidationMode: "strict"` sends only the validated ones. Response header validation is lazy until `validatedHeaders` is read, unless `responseHeaderValidation: "eager"` is set so a mismatch rejects the fetch itself.

When a schema rejects a value, Prapti wraps the library error in `PraptiValidationError`:

```ts
import { PraptiValidationError } from "prapti";

try {
  const response = await fetch("/api/users/1", {
    validate: { response: { body: UserSchema } },
  });
  return await response.json();
} catch (error) {
  if (error instanceof PraptiValidationError) {
    // error.source: "request.body" | "request.headers" | "response.body" | "response.headers"
    // error.url, error.method
    // error.cause: the original ZodError
    // treat this as a contract failure, not a network failure
  }
  throw error;
}
```

One error shape across every validated call, in both directions, with the original library error preserved as `cause`. Your logging can tell a validation failure apart from a network failure, and the field-level Zod issues are still there to read.

Prapti throws, and that is the right failure mode for a fetcher boundary. An invalid response is a broken contract, not a user mistake, so it should fail immediately instead of turning into `undefined` somewhere in the UI. The original `ZodError` stays available on `error.cause`, so you can inspect its `issues` or call `.flatten()` when you report the failure. Zod's other parser, `safeParse`, is for boundaries where failure is expected: validate a user's form or query input on the server with `safeParse` and return a 422 with field errors, while the client's `validate.request.body` catches malformed payloads before they are sent. Throw for contract failures; return structured errors for user input.

Under the `validate` block, Prapti calls the adapter's `parse` or `parseAsync`. Async refinements work automatically, and the adapter is the only part that knows which library you use. It ships adapters for Zod, Valibot and Yup as separate entry points, plus the `ValidationAdapter` interface (`parse`, optional `parseAsync`) for anything else. Validation libraries are optional peer dependencies and unused adapters tree-shake away. If the wire format is not plain JSON, pass a custom serializer, for example `superjson`, and request bodies and `response.json()` will share it. FormData and URLSearchParams bodies are converted for validation and rebuilt afterward.

The wrapper needs no framework, code generator, schema language or build plugin. It is a small layer around native fetch. In the package's size-limit check, the core ESM entry is about 2.2 kB minified and brotlied; the adapter and validation library you choose sit beside it.

## RPC is the same boundary with a name

If you use an RPC layer instead of hand-written fetch calls, the boundary has a name: the procedure. The rule does not change. Validation belongs in the layer that defines and calls procedures, not in each handler and not in the components that call them.

Stripped of library names, a procedure with boundary validation looks like this:

```ts
// Server: the RPC layer parses input before the handler and output before returning.
const createUser = procedure({
  input: CreateUserSchema,
  output: UserSchema,
  async handler(input) {
    // input has been parsed and is typed: { name: string; email: string }
    return db.users.create(input);
  },
});
```

The handler never receives raw JSON. It receives a value that passed the contract, with the right type and any transforms applied. The output is checked against `UserSchema` before the caller sees it, so the handler's return type is not just a compile-time promise. The client imports the same contract, so its call is typed and the value it receives is checked at the boundary as well.

This is what people usually mean when they say an RPC framework is type-safe, and it is worth checking which kind of type safety it gives. If procedure types are inferred from handler signatures and nothing validates the value at runtime, you have a convenient compile-time assertion. It is erased when the code runs. The handler can return a value with an extra field, a missing one, or a string where a number was promised, and nothing notices until something breaks. A procedure definition with validated input and output is different: the type comes from the schema, and the schema runs at the edge.

If your RPC layer already validates input and output with shared schemas, you already have the thing this post is arguing for. If it only generates types, the fix is small: put schemas in the contract and let the procedure layer parse both ends. If the RPC client runs on fetch underneath, the fetcher can carry the same validation as a second line of defense at the HTTP edge.

## The rule does not stop at the network

The fetcher and RPC layer are the boundaries this post is about because they are where TypeScript apps most often write `as` and call it type-safe. The same rule applies wherever data enters a process without TypeScript watching.

- **Environment and config.** Parse `process.env` once at startup with a Zod schema, fail immediately if it is wrong, and export the typed result. Every consumer imports that object instead of reading `process.env.PORT!` and discovering `undefined` three requests into production.
- **Webhooks and queue payloads.** A webhook or job arrives from outside your types. Parse the fields you actually use before running business logic, validate the event type with a literal or enum, and log the raw payload with the validation error so schema drift is obvious.
- **Query strings and forms.** HTTP and forms give you strings. Coerce and bound them at the route boundary with `z.coerce.number()`, `.trim()` and `.min()`/`.max()`, then let the handler receive typed values. Use `safeParse` there to return field errors to the user.

The schema is the same kind of artifact in all three places: a runtime value that carries its own type. Once you start treating boundaries as the place where parsing happens, reaching for `as` starts to look like what it is, which is skipping the check.

## What changes in practice

The difference is easiest to see side by side.

| Where validation lives | Type comes from | Runtime check | First place a mismatch shows up |
|---|---|---|---|
| `as User` after `fetch` | a hand-written type or assertion | none | a component or calculation, later |
| `UserSchema.parse` at each call site | the schema, where someone remembered to use it | only on calls that parse | wherever the forgotten call later breaks |
| Fetcher or RPC boundary with a shared schema | the shared schema, on both sides | every validated request and response, both directions | the boundary, with URL, method, source and cause |

Once the boundary owns validation, the code around it gets simpler. Components receive values that are already typed and already checked, so they stop guarding against shapes. Services stop importing schemas just to parse another layer's response. Request code stops re-implementing JSON serialization and `Content-Type` handling. The schema file becomes the one place to look when you want to know what an endpoint accepts and returns; the `validate` block next to a fetch call tells you whether that call participates.

It is also easy to adopt by degrees. Keep native fetch everywhere else. Move one endpoint to a validated call, or one API module. When you are ready, wrap the shared fetcher and add `validate` to the calls where drift would hurt: authentication, payments, writes, data that drives calculations, anything from an external service. The response is still a `Response`; if you remove the wrapper later, the calls are ordinary fetch calls.

## The objections

**"TypeScript already checks my API calls."** TypeScript checks your code against the types you wrote. It never sees the response bytes. `response.json()` is `any`, and a generated or declared response type is erased at runtime. The schema is the part that still exists when the code runs.

**"I can just call `parse` after each fetch."** You can, and it is better than casting. But the parse is then optional at every call site, error handling is repeated, and the compiler cannot tell validated data from unvalidated data. Moving the parse into the fetcher makes validation part of the call itself and gives every failure the same shape.

**"Does the RPC framework not handle this?"** Only if its procedures validate input and output at runtime with shared schemas. Inferred TypeScript types alone are not a runtime guarantee. Look for where the parse happens on both the way in and the way out.

**"Won't this couple me to a validation library or a client?"** The contract is a schema, and the adapter is swappable: Zod, Valibot, Yup, or a custom object with `parse` and optional `parseAsync`. Prapti has no required runtime dependencies, validation libraries are optional peers, and the response extends the native `Response`. The coupling you keep is to the contract, which is the part you wanted shared anyway.

**"What about performance?"** Every validated call runs one schema parse over data that just crossed the network. The parse is the cheap part next to the round trip, and you choose which calls carry a schema. Calls without one run native fetch.

## What it does not solve

Validation at the boundary checks shape and types. It does not check truth or permission. A schema can confirm that `role` is a string without knowing that this user is not allowed to set it. Authorization, ownership checks and business rules belong in the server's domain logic. Generated row schemas are especially dangerous as write input if you do not narrow them: if a column is in the schema, a validated request can contain it.

Client-side validation is also not security. Anyone can bypass your fetcher with curl. The server has to parse incoming data against the contract too. End-to-end means both ends enforce it; the client check keeps bad responses out of your UI, not bad requests out of your database.

A few mechanics are worth knowing. Response body validation happens when you call `response.json()` (or `formData()` or `urlSearchParams()`); `text()`, `blob()` and `arrayBuffer()` pass through unvalidated. Response header validation happens when you read `validatedHeaders`, unless eager mode is on. `fetch` still resolves for non-2xx responses, so check `response.ok` or validate an error body with its own schema. And Zod objects strip unknown keys by default; use `.strict()` where an unexpected field should be an error.

None of this weakens the main point. It just marks the edge of what a boundary check promises: the data has the shape the contract says it has. The rest is still your application's job.

## What it comes down to

Type safety across the network was always two separate claims. The first is about the code you wrote: the types line up at compile time. The second is about the value that arrives: it matches the contract when the code runs. TypeScript only gives you the first. A shared schema validated at the boundary gives you both.

That boundary is the fetcher or the RPC layer. It is the one place that sees every request and every response, the one place a schema can check both directions, and the one place errors can name the URL, method, source and underlying validation issue. If the schema comes from PostgreSQL through Kanel or Yeti, there is no second definition to maintain. One schema, generated once, imported on both sides, enforced on both sides.

Prapti is the fetch half of that idea in a small package: same fetch, one `validate` block, typed output, normalized errors, and adapters for the validation library you already use. Pick the endpoint in your app whose failure would hurt most, wrap the fetcher, and add its schema. Once that call returns data you no longer have to doubt, going back to `any` is hard to justify.

```bash
npm install prapti zod
```

The [prapti README](https://github.com/kiranojhanp/prapti#readme) has the full API, the [source](https://github.com/kiranojhanp/prapti) is on GitHub, and [You Probably Don’t Need an ORM in 2026](/writing/you-probably-dont-need-an-orm-in-2026/) explains the generated-schema workflow in more depth. When the schema changes, regenerate; when the boundary rejects a value, fix the side that broke the contract. That is the whole discipline.
