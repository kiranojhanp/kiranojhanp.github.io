import { YetiParser } from '@yeti-org/parse';
import { validate } from '@yeti-org/validate';
import { PostgresGenerator } from '@yeti-org/pg-generator';
import { MySQLGenerator } from '@yeti-org/mysql-generator';
import { SQLiteGenerator } from '@yeti-org/sqlite-generator';
import { MSSQLGenerator } from '@yeti-org/mssql-generator';

const GENERATORS = {
  postgres: PostgresGenerator,
  mysql: MySQLGenerator,
  sqlite: SQLiteGenerator,
  mssql: MSSQLGenerator,
};

const OPEN_FENCE = /^(\s{0,3})(`{3,}|~{3,})([^\n]*)$/;
const SCHEMA_INFO = /^yeti(?:\s+([A-Za-z][\w-]*))?$/;
const SQL_INFO = /^sql\s+yeti:([A-Za-z][\w-]*):([a-z]+)$/;

function isClosingFence(line, fence) {
  const match = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
  return Boolean(match && match[1][0] === fence.char && match[1].length >= fence.length);
}

function generateSql(id, dialect, source) {
  const Generator = GENERATORS[dialect];
  if (!Generator) {
    throw new Error(
      `Unknown Yeti dialect "${dialect}" for schema "${id}". Use one of: ${Object.keys(GENERATORS).join(', ')}.`,
    );
  }

  const { ast, errors } = new YetiParser(source).parse();
  const diagnostics = [...errors, ...validate(ast)];
  const errorsOnly = diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
  if (errorsOnly.length > 0) {
    const details = errorsOnly
      .map((diagnostic) => {
        const loc = diagnostic.loc
          ? `${diagnostic.loc.startLine}:${diagnostic.loc.startColumn} `
          : '';
        const code = diagnostic.code ? `[${diagnostic.code}] ` : '';
        return `  ${loc}${code}${diagnostic.message}`;
      })
      .join('\n');
    throw new Error(`Yeti schema "${id}" failed validation:\n${details}`);
  }

  return new Generator().generateSQL(ast).replace(/\n+$/, '');
}

/**
 * Replaces generated SQL code fences with real Yeti output at build time.
 *
 * Mark a Yeti schema block with a name:      ```yeti blog
 * Then leave an SQL block for the build:     ```sql yeti:blog:postgres
 * The SQL block body must be empty; the build parses the named schema with
 * @yeti-org/parse, validates it, and fills the fence with the chosen generator.
 */
export function hydrateYetiCodeBlocks(markdown) {
  const lines = markdown.split('\n');
  const schemas = new Map();
  const output = [];

  let i = 0;
  while (i < lines.length) {
    const open = OPEN_FENCE.exec(lines[i]);
    if (!open) {
      output.push(lines[i]);
      i += 1;
      continue;
    }

    const [opening, indent, fence, rawInfo] = open;
    const fenceInfo = { char: fence[0], length: fence.length };
    let closeIndex = -1;
    for (let j = i + 1; j < lines.length; j += 1) {
      if (isClosingFence(lines[j], fenceInfo)) {
        closeIndex = j;
        break;
      }
    }

    if (closeIndex === -1) {
      output.push(...lines.slice(i));
      break;
    }

    const info = rawInfo.trim();
    const body = lines.slice(i + 1, closeIndex);
    const closeLine = lines[closeIndex];
    const schemaMatch = SCHEMA_INFO.exec(info);
    const sqlMatch = SQL_INFO.exec(info);

    if (schemaMatch) {
      const id = schemaMatch[1];
      output.push(`${indent}${fence}yeti`);
      output.push(...body);
      output.push(closeLine);
      if (id) {
        if (schemas.has(id)) {
          throw new Error(`Duplicate Yeti schema block id "${id}".`);
        }
        schemas.set(id, body.join('\n'));
      }
    } else if (sqlMatch) {
      const [, id, dialect] = sqlMatch;
      if (body.some((line) => line.trim() !== '')) {
        throw new Error(
          `The generated SQL block "sql yeti:${id}:${dialect}" must be empty; the build fills it from the "${id}" schema.`,
        );
      }
      const source = schemas.get(id);
      if (!source) {
        throw new Error(
          `The generated SQL block "sql yeti:${id}:${dialect}" needs a preceding "yeti ${id}" schema block.`,
        );
      }
      const sql = generateSql(id, dialect, source);
      output.push(`${indent}${fence}sql`);
      output.push(...sql.split('\n'));
      output.push(closeLine);
    } else {
      output.push(...lines.slice(i, closeIndex + 1));
    }

    i = closeIndex + 1;
  }

  return output.join('\n');
}
