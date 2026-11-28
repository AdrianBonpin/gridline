import { describe, expect, it } from "vitest";
import {
  demoQueries,
  demoTables,
  isDestructiveStatement,
  resolveDemoQuery,
  tableByName,
} from "./demoData";

/**
 * The demo catalogue's own invariant: it holds an answer for the statements it
 * documents and for nothing else, and it never answers a statement that would
 * change a database.
 *
 * The island test proves the editor renders what this decides; this proves the
 * decision, including the cases a visitor can reach that a rendered grid would
 * hide — a destructive verb behind a comment, or a query that merely resembles
 * a documented one.
 */
describe("the demo answers only what it documents", () => {
  it("has an answer for every statement in its catalogue, shaped as documented", () => {
    for (const query of demoQueries) {
      const outcome = resolveDemoQuery(query.sql);
      expect(outcome.kind, `${query.sql} is no longer answerable`).toBe("rows");
      if (outcome.kind !== "rows") continue;
      expect(outcome.columns).toEqual(query.result.columns);
      expect(outcome.rows).toEqual(query.result.rows);
    }
  });

  it("ignores case, comments and the trailing semicolon on a documented statement", () => {
    const documented = demoQueries[0].sql;
    const asTyped = `-- my query\n  ${documented.replace(/;$/, "").toLowerCase()}  \n`;
    expect(resolveDemoQuery(asTyped).kind).toBe("rows");
  });

  it("refuses a statement that only resembles a documented one", () => {
    const documented = demoQueries[0].sql;
    const lookalike = documented.replace("WHERE role = 'admin'", "WHERE role = 'viewer'");
    const outcome = resolveDemoQuery(lookalike);
    expect(outcome.kind).toBe("unsupported");
    if (outcome.kind !== "unsupported") return;
    // The refusal carries the text it refused, so the panel can show it back.
    expect(outcome.sql).toBe(lookalike.trim());
    // And names what it can answer instead.
    expect(outcome.supported).toEqual(demoQueries.map((query) => query.sql));
  });

  it("answers the documented admin query with the admins, and nobody else", () => {
    const outcome = resolveDemoQuery("SELECT * FROM users WHERE role = 'admin';");
    expect(outcome.kind).toBe("rows");
    if (outcome.kind !== "rows") return;
    const names = outcome.rows.map((row) => row[1]);
    const roleIndex = tableByName("users").columns.findIndex((column) => column.name === "role");
    const admins = demoTables
      .find((table) => table.name === "users")
      ?.rows.filter((row) => row[roleIndex] === "admin")
      .map((row) => row[1]);
    expect(names).toEqual(admins);
  });
});

describe("a statement that would change a database is recognisable", () => {
  for (const sql of [
    "DROP TABLE users;",
    "delete from users;",
    "UPDATE users SET role = 'admin';",
    "insert into users (name) values ('x');",
    "TRUNCATE users;",
    "alter table users add column x int;",
    "create index on users (name);",
    "grant select on users to someone;",
    // A comment before the verb does not hide it.
    "-- tidy up\n  DROP TABLE users;",
    // A data-modifying CTE hides its verb behind `WITH`.
    "WITH gone AS (DELETE FROM users RETURNING *) SELECT * FROM gone;",
    // A second statement after a harmless one still changes the database.
    "SELECT 1; DROP TABLE users;",
  ]) {
    it(`recognises ${JSON.stringify(sql)}`, () => {
      expect(isDestructiveStatement(sql)).toBe(true);
    });
  }

  for (const sql of [
    "SELECT * FROM users;",
    "select count(*) from orders where status = 'delete';",
    "/* SELECT is not a verb here */ select 1;",
  ]) {
    it(`does not mistake ${JSON.stringify(sql)} for one`, () => {
      expect(isDestructiveStatement(sql)).toBe(false);
    });
  }

  it("refuses a destructive statement even if the catalogue ever held it", () => {
    // The invariant is structural, not a property of today's catalogue: the
    // documented answers are all reads, and anything else is refused.
    for (const query of demoQueries) {
      expect(isDestructiveStatement(query.sql), `${query.sql} is destructive`).toBe(false);
    }
    expect(resolveDemoQuery("DROP TABLE users;").kind).toBe("unsupported");
  });
});
