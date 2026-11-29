/**
 * The Demo Replica's content: the demo database, the queries it can answer, the
 * saved connections, and the non-table objects.
 *
 * Everything here is invented sample data that matches the application's own
 * demo database (`desktop/` seeds the same tables). There are no captured pixels
 * and no real user data anywhere in this file, which is the point: the replica
 * cannot leak a machine's paths because it was never a screenshot.
 *
 * The query catalogue is deliberately a *list of answerable statements* rather
 * than a SQL engine. `resolveDemoQuery` matches a normalised statement against
 * this list and otherwise says the demo cannot answer it — the replica never
 * invents a result for a query it did not understand.
 */

export interface DemoColumn {
  name: string;
  data_type: string;
  is_pk?: boolean;
  is_fk?: boolean;
  fk_ref?: [string, string];
  is_nullable?: boolean;
}

export interface DemoTable {
  name: string;
  table_type: "TABLE" | "VIEW";
  columns: DemoColumn[];
  rows: unknown[][];
}

/** The demo's `users` rows, shared by the table view and the query catalogue. */
const USER_COLUMNS: DemoColumn[] = [
  { name: "id", data_type: "int4", is_pk: true },
  { name: "name", data_type: "text" },
  { name: "email", data_type: "text" },
  { name: "role", data_type: "text" },
  { name: "created_at", data_type: "timestamptz" },
  { name: "metadata", data_type: "jsonb" },
];

const USER_ROWS: unknown[][] = [
  [1, "Ada Lovelace", "ada@example.com", "admin", "2024-01-15 09:30:00+00", { active: true, plan: "pro" }],
  [2, "Grace Hopper", "grace@example.com", "editor", "2024-02-03 14:12:00+00", { active: true, plan: "free" }],
  [3, "Alan Turing", "alan@example.com", "viewer", "2024-03-22 08:45:00+00", { active: false, plan: "free" }],
  [4, "Katherine Johnson", "katherine@example.com", "editor", "2024-04-10 18:20:00+00", { active: true, plan: "pro" }],
  [5, "Margaret Hamilton", "margaret@example.com", "admin", "2024-05-01 11:05:00+00", { active: true, plan: "enterprise" }],
  [6, "Tim Berners-Lee", "tim@example.com", "viewer", "2024-06-19 16:40:00+00", { active: true, plan: "free" }],
  [7, "Barbara Liskov", "barbara@example.com", "editor", "2024-07-07 10:15:00+00", { active: false, plan: "pro" }],
  [8, "Donald Knuth", "donald@example.com", "viewer", "2024-08-25 13:55:00+00", { active: true, plan: "free" }],
];

const ORDER_COLUMNS: DemoColumn[] = [
  { name: "id", data_type: "int4", is_pk: true },
  { name: "user_id", data_type: "int4", is_fk: true, fk_ref: ["users", "id"] },
  { name: "total", data_type: "numeric" },
  { name: "status", data_type: "text" },
  { name: "created_at", data_type: "timestamptz" },
];

const ORDER_ROWS: unknown[][] = [
  [1, 1, 129.99, "completed", "2024-05-12 10:00:00+00"],
  [2, 2, 45.5, "pending", "2024-06-01 09:30:00+00"],
  [3, 1, 89.0, "shipped", "2024-06-15 14:20:00+00"],
  [4, 4, 250.0, "completed", "2024-07-02 11:45:00+00"],
  [5, 6, 19.99, "cancelled", "2024-07-20 08:10:00+00"],
  [6, 2, 320.75, "completed", "2024-08-08 17:05:00+00"],
];

export const demoTables: DemoTable[] = [
  { name: "users", table_type: "TABLE", columns: USER_COLUMNS, rows: USER_ROWS },
  { name: "orders", table_type: "TABLE", columns: ORDER_COLUMNS, rows: ORDER_ROWS },
  {
    name: "products",
    table_type: "TABLE",
    columns: [
      { name: "id", data_type: "int4", is_pk: true },
      { name: "name", data_type: "text" },
      { name: "price", data_type: "numeric" },
      { name: "stock", data_type: "int4" },
      { name: "category_id", data_type: "int4", is_fk: true, fk_ref: ["categories", "id"] },
    ],
    rows: [
      [1, "Wireless Mouse", 29.99, 150, 1],
      [2, "Mechanical Keyboard", 89.0, 42, 1],
      [3, '27" Monitor', 249.99, 18, 3],
      [4, "USB-C Hub", 45.5, 200, 1],
      [5, "Laptop Stand", 39.0, 75, 2],
      [6, "Desk Mat", 24.99, 120, 2],
    ],
  },
  {
    name: "categories",
    table_type: "TABLE",
    columns: [
      { name: "id", data_type: "int4", is_pk: true },
      { name: "name", data_type: "text" },
    ],
    rows: [
      [1, "Accessories"],
      [2, "Furniture"],
      [3, "Electronics"],
    ],
  },
  {
    name: "audit_log",
    table_type: "TABLE",
    columns: [
      { name: "id", data_type: "int4", is_pk: true },
      { name: "action", data_type: "text" },
      { name: "details", data_type: "jsonb" },
      { name: "created_at", data_type: "timestamptz" },
    ],
    rows: [
      [1, "user.login", { ip: "192.168.1.10", device: "macos" }, "2024-08-01 09:00:00+00"],
      [2, "order.created", { order_id: 6, total: 320.75 }, "2024-08-08 17:05:00+00"],
      [3, "user.updated", { user_id: 3, field: "role" }, "2024-08-10 12:30:00+00"],
      [4, "export.run", { format: "csv", rows: 500 }, "2024-08-12 15:45:00+00"],
    ],
  },
  {
    name: "order_summary",
    table_type: "VIEW",
    columns: [
      { name: "user_id", data_type: "int4" },
      { name: "total_orders", data_type: "int8" },
      { name: "total_spent", data_type: "numeric" },
    ],
    rows: [
      [1, 2, 218.99],
      [2, 2, 366.25],
      [4, 1, 250.0],
      [6, 1, 19.99],
    ],
  },
];

export function tableByName(name: string): DemoTable {
  const table = demoTables.find((candidate) => candidate.name === name);
  if (!table) throw new Error(`the demo database has no table named "${name}"`);
  return table;
}

/** Tables a visitor can edit: a view has no row identity to write back to. */
export function isEditableTable(name: string): boolean {
  return tableByName(name).table_type === "TABLE";
}

/**
 * Why a column cannot be edited, or `null` when it can.
 *
 * The application's rule, stated once: a row is written back to by its primary
 * key, so that column is never an edit target. The replica refuses the same
 * columns — a demo that accepts the edit would teach the opposite of what the
 * software does.
 */
export function columnReadOnlyReason(column: DemoColumn): string | null {
  return column.is_pk
    ? `${column.name} is the primary key. Gridline addresses the row by it, so it is never edited.`
    : null;
}

/** Why a whole table's grid is read-only, or `null` when it is editable. */
export function tableReadOnlyReason(name: string): string | null {
  return isEditableTable(name)
    ? null
    : `${name} is a view. It has no row identity to write back to.`;
}

/**
 * `desktop/src/lib/utils.ts` → `TYPE_ABBREV` + `abbreviateType`, verbatim.
 *
 * The app prints a column's abbreviated type beside its name, in the tree and in
 * the grid header. The demo's PostgreSQL columns are already short (`int4`,
 * `jsonb`), so most of the app's map passes them through unchanged — which is
 * the point of porting the function instead of inventing a shorter label for the
 * replica (`num`, `ts`), as an earlier revision did.
 */
const TYPE_ABBREV: Record<string, string> = {
  integer: "int",
  bigint: "int8",
  smallint: "int2",
  "character varying": "varchar",
  character: "char",
  "timestamp with time zone": "timestamptz",
  "timestamp without time zone": "timestamp",
  "time with time zone": "timetz",
  "time without time zone": "time",
  boolean: "bool",
  "double precision": "float8",
  real: "float4",
};

export function abbreviateType(dataType: string): string {
  return TYPE_ABBREV[dataType.toLowerCase()] ?? dataType;
}

// ─── the queries the demo can answer ────────────────────

export interface DemoQuery {
  sql: string;
  favorite?: boolean;
  result: { columns: DemoColumn[]; rows: unknown[][] };
}

const usersById = new Map(USER_ROWS.map((row) => [String(row[0]), row]));

/** Computed from the demo rows, so a query's answer cannot disagree with its table. */
const adminUsers = USER_ROWS.filter((row) => row[3] === "admin");
const productsByPrice = [...tableByName("products").rows].sort(
  (left, right) => Number(right[2]) - Number(left[2]),
);
const orderStatuses = (() => {
  const counts = new Map<string, number>();
  for (const row of ORDER_ROWS) counts.set(String(row[3]), (counts.get(String(row[3])) ?? 0) + 1);
  return [...counts.entries()].map(([status, count]) => [status, count]);
})();
const orderTotals = ORDER_ROWS.map((row) => [usersById.get(String(row[1]))?.[1] ?? null, row[2]]);
const auditByDate = [...tableByName("audit_log").rows].sort((left, right) =>
  String(right[3]).localeCompare(String(left[3])),
);

export const demoQueries: DemoQuery[] = [
  {
    sql: "SELECT * FROM users WHERE role = 'admin';",
    favorite: true,
    result: { columns: USER_COLUMNS, rows: adminUsers },
  },
  {
    sql: "SELECT id, name, price FROM products ORDER BY price DESC;",
    result: {
      columns: [
        { name: "id", data_type: "int4", is_pk: true },
        { name: "name", data_type: "text" },
        { name: "price", data_type: "numeric" },
      ],
      rows: productsByPrice.map((row) => [row[0], row[1], row[2]]),
    },
  },
  {
    sql: "SELECT status, COUNT(*) FROM orders GROUP BY status;",
    result: {
      columns: [
        { name: "status", data_type: "text" },
        { name: "count", data_type: "int8" },
      ],
      rows: orderStatuses,
    },
  },
  {
    sql: "SELECT u.name, o.total FROM users u JOIN orders o ON o.user_id = u.id;",
    result: {
      columns: [
        { name: "name", data_type: "text" },
        { name: "total", data_type: "numeric" },
      ],
      rows: orderTotals,
    },
  },
  {
    sql: "SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 10;",
    favorite: true,
    result: { columns: tableByName("audit_log").columns, rows: auditByDate },
  },
];

export const defaultQuery = demoQueries[0].sql;

export type DemoQueryOutcome =
  | { kind: "rows"; columns: DemoColumn[]; rows: unknown[][] }
  | { kind: "unsupported"; sql: string; supported: string[] };

/** A statement's text with its comments removed, so a verb behind `--` is still seen. */
function withoutComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
}

/** Normalise a statement for comparison: case, comments, whitespace and the trailing `;`. */
function normaliseSql(sql: string): string {
  return withoutComments(sql).replace(/\s+/g, " ").replace(/;\s*$/, "").trim().toLowerCase();
}

/** Verbs that change data or schema, and so can never be answered by the demo. */
const DESTRUCTIVE_VERBS = new Set([
  "insert",
  "update",
  "delete",
  "merge",
  "drop",
  "alter",
  "truncate",
  "create",
  "replace",
  "grant",
  "revoke",
  "comment",
  "vacuum",
  "reindex",
  "cluster",
  "refresh",
  "copy",
  "call",
  "do",
]);

/**
 * Whether a statement would change the database rather than read it.
 *
 * The replica answers nothing destructive, so this decides *how a refusal is
 * worded*: a visitor who typed `DROP TABLE users;` is told the demo did not
 * drop anything, rather than being left to infer it from a generic refusal.
 * Comments and string literals are ignored, so `-- tidy up` before the verb
 * cannot hide it, and a data-modifying CTE (`WITH … DELETE …`) is caught even
 * though `WITH` leads the statement.
 */
export function isDestructiveStatement(sql: string): boolean {
  return withoutComments(sql)
    .split(";")
    .some((statement) => {
      const words = statement
        .toLowerCase()
        .replace(/'(?:[^']|'')*'/g, "''")
        .split(/[\s(]+/)
        .filter(Boolean);
      const first = words[0];
      if (first === undefined) return false;
      if (DESTRUCTIVE_VERBS.has(first)) return true;
      return first === "with" && words.some((word) => DESTRUCTIVE_VERBS.has(word));
    });
}

/**
 * The answer this demo can give for a statement, or an honest refusal.
 *
 * A statement that is not one of the demo's own queries is *not* run against
 * anything: the replica has no SQL engine and will not pretend it has one. A
 * destructive statement is refused even if some later entry ever matched it, so
 * "nothing destructive is ever reported as successful" is a property of this
 * function rather than of today's catalogue.
 */
export function resolveDemoQuery(sql: string): DemoQueryOutcome {
  const wanted = normaliseSql(sql);
  const known = isDestructiveStatement(sql)
    ? undefined
    : demoQueries.find((query) => normaliseSql(query.sql) === wanted);
  if (known) return { kind: "rows", columns: known.result.columns, rows: known.result.rows };
  return {
    kind: "unsupported",
    sql: sql.trim(),
    supported: demoQueries.map((query) => query.sql),
  };
}

// ─── Home: saved connections ────────────────────────────

export type DemoDbType = "postgresql" | "mysql" | "sqlite";

export interface DemoConnection {
  id: string;
  name: string;
  db_type: DemoDbType;
  host: string;
  /** The port the card's mono line prints after the host, as the app does. */
  port: number | null;
  database: string;
  environment: "Production" | "Staging" | "Development";
  /** `null` is the unfiled root of the connection tree. */
  folder: string | null;
  favorite: boolean;
  tags: string[];
}

/**
 * A demo tag, shaped the way the app's `TagBadge` reads one: a name and the
 * colour the badge is tinted with (`borderColor`/`color` at full strength and
 * the same colour at 8% for the fill).
 */
export interface DemoTag {
  name: string;
  color: string;
}

export const demoTags: DemoTag[] = [
  { name: "shop", color: "#2563EB" },
  { name: "primary", color: "#22C55E" },
  { name: "reports", color: "#8B5CF6" },
  { name: "mysql", color: "#F59E0B" },
  { name: "demo", color: "#06B6D4" },
  { name: "work", color: "#EF4444" },
  { name: "client", color: "#EC4899" },
];

export const tagByName = (name: string): DemoTag =>
  demoTags.find((tag) => tag.name === name) ?? { name, color: "#2563EB" };

/** A folder card, as the app's `ConnectionGrid` renders one. */
export interface DemoFolder {
  name: string;
  tags: string[];
}

export const demoFolders: DemoFolder[] = [
  { name: "Work", tags: ["work"] },
  { name: "Personal", tags: [] },
  { name: "Client", tags: ["client"] },
];

export const demoConnections: DemoConnection[] = [
  {
    id: "shop-prod",
    name: "shop production",
    db_type: "postgresql",
    host: "db.shop.example.com",
    port: 5432,
    database: "shop",
    environment: "Production",
    folder: "Work",
    favorite: true,
    tags: ["shop", "primary"],
  },
  {
    id: "shop-staging",
    name: "shop staging",
    db_type: "postgresql",
    host: "staging.shop.example.com",
    port: 5432,
    database: "shop",
    environment: "Staging",
    folder: "Work",
    favorite: false,
    tags: ["shop"],
  },
  {
    id: "analytics",
    name: "analytics",
    db_type: "postgresql",
    host: "analytics.example.com",
    port: 5432,
    database: "warehouse",
    environment: "Production",
    folder: "Work",
    favorite: true,
    tags: ["reports"],
  },
  {
    id: "blog",
    name: "blog",
    db_type: "mysql",
    host: "blog.example.com",
    port: 3306,
    database: "blog",
    environment: "Production",
    folder: "Client",
    favorite: false,
    tags: ["mysql"],
  },
  {
    id: "scratch",
    name: "scratch",
    db_type: "postgresql",
    host: "127.0.0.1",
    port: 5432,
    database: "scratch",
    environment: "Development",
    folder: "Personal",
    favorite: false,
    tags: [],
  },
  {
    id: "local-demo",
    name: "local demo",
    db_type: "sqlite",
    host: "gridline-demo.sqlite",
    port: null,
    database: "demo",
    environment: "Development",
    folder: "Personal",
    favorite: true,
    tags: ["demo"],
  },
  {
    id: "playground",
    name: "playground",
    db_type: "postgresql",
    host: "127.0.0.1",
    port: 5432,
    database: "playground",
    environment: "Development",
    folder: null,
    favorite: false,
    tags: [],
  },
];

/**
 * The root strip's recent connections, most recent first.
 *
 * The app keeps this list in its store (`recordRecent` on open). The replica's is
 * fixed demo data: a plausible working set, so the strip shows the shape the app
 * shows — one row of chips above the folder grid — without inventing a visit
 * history the visitor did not have.
 */
export const demoRecent: string[] = ["shop-prod", "local-demo", "analytics", "blog", "scratch"];

export const dbTypeLabels: Record<DemoDbType, string> = {
  postgresql: "PostgreSQL",
  mysql: "MySQL",
  sqlite: "SQLite",
};

/**
 * The environment badge's colours, verbatim from `desktop/src/lib/environment.ts`
 * (`ENV_COLORS`) with the app's capitalised labels beside them.
 */
export const environmentStyles: Record<string, { label: string; className: string }> = {
  production: {
    label: "Production",
    className: "bg-red-500/20 text-red-400 border-red-500/30",
  },
  staging: {
    label: "Staging",
    className: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  },
  development: {
    label: "Development",
    className: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  },
};

// ─── Queries: the saved list ────────────────────────────

/**
 * The Queries panel's Saved tab.
 *
 * A saved query names a statement, the folder it was filed in, and its text —
 * `desktop/src/components/queries/QueriesPanel.tsx` renders exactly those three
 * things. Each row's text *is* a catalogue entry (by reference, so the statement
 * is written once), which is what makes loading one and running it an answer
 * rather than a refusal.
 */
export interface DemoSavedQuery {
  id: string;
  name: string;
  folder: string | null;
  sql: string;
}

export const demoSavedQueries: DemoSavedQuery[] = [
  { id: "sq-admins", name: "Admins", folder: "Reports", sql: demoQueries[0].sql },
  {
    id: "sq-catalogue",
    name: "Product catalogue by price",
    folder: "Reports",
    sql: demoQueries[1].sql,
  },
  { id: "sq-status", name: "Orders per status", folder: null, sql: demoQueries[2].sql },
];

// ─── Objects ────────────────────────────────────────────

/**
 * One non-table object, shaped the way the application's detail view reads it.
 *
 * The fields mirror `desktop/src/components/db-viewer/objects/ObjectDetail.tsx`:
 * a signature of `label: value` rows under the type's own section heading, the
 * positional arguments a function takes, the labels an enum carries, the
 * source or definition the type has, and (for an extension) its comment.
 */
export interface DemoObjectItem {
  name: string;
  schema?: string;
  /** The argument list, printed beside the name where the type has one. */
  signature?: string;
  /** A function's language, printed beside its source as the application does. */
  language?: string;
  detail: { label: string; value: string; mono?: boolean; accent?: boolean }[];
  /** A function's arguments, in order, as the application lists them. */
  arguments?: { name: string; type: string }[];
  /** The definition the type has: a function body, a trigger's statement, DDL. */
  source?: string;
  /** An enum's labels, in their declared order. */
  labels?: string[];
  /** An extension's comment, printed as prose under its versions and schema. */
  note?: string;
}

export type ObjectType = "functions" | "triggers" | "sequences" | "enums" | "extensions";

export const objectTypes: ObjectType[] = [
  "functions",
  "triggers",
  "sequences",
  "enums",
  "extensions",
];

export const objectTypeLabels: Record<ObjectType, string> = {
  functions: "Functions",
  triggers: "Triggers",
  sequences: "Sequences",
  enums: "Enums",
  extensions: "Extensions",
};

export const demoObjects: Record<ObjectType, DemoObjectItem[]> = {
  functions: [
    {
      name: "get_user_orders",
      schema: "public",
      signature: "(uid int4)",
      language: "plpgsql",
      detail: [
        { label: "Returns", value: "SETOF orders", mono: true, accent: true },
        { label: "Language", value: "plpgsql" },
        { label: "Kind", value: "Function" },
        { label: "Schema", value: "public", mono: true },
      ],
      arguments: [{ name: "uid", type: "int4" }],
      source: `CREATE OR REPLACE FUNCTION public.get_user_orders(uid int4)
RETURNS SETOF orders
LANGUAGE plpgsql
AS $function$
BEGIN
    RETURN QUERY
    SELECT *
    FROM orders
    WHERE user_id = uid
    ORDER BY created_at DESC;
END;
$function$;`,
    },
    {
      name: "total_spent",
      schema: "public",
      signature: "(uid int4)",
      language: "sql",
      detail: [
        { label: "Returns", value: "numeric", mono: true, accent: true },
        { label: "Language", value: "sql" },
        { label: "Kind", value: "Function" },
        { label: "Schema", value: "public", mono: true },
      ],
      arguments: [{ name: "uid", type: "int4" }],
      source: `CREATE FUNCTION public.total_spent(uid int4)
RETURNS numeric
LANGUAGE sql
AS $function$
  SELECT COALESCE(SUM(total), 0)
  FROM orders
  WHERE user_id = uid
    AND status <> 'cancelled';
$function$;`,
    },
  ],
  triggers: [
    {
      name: "set_updated_at",
      schema: "public",
      detail: [
        { label: "Table", value: "public.users", mono: true },
        { label: "Event", value: "UPDATE" },
        { label: "Timing", value: "BEFORE ROW" },
        { label: "Status", value: "ENABLED" },
        { label: "Schema", value: "public", mono: true },
      ],
      source: `CREATE TRIGGER set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();`,
    },
  ],
  sequences: [
    {
      name: "users_id_seq",
      schema: "public",
      signature: "users.id",
      detail: [
        { label: "Current Value", value: "8", mono: true, accent: true },
        { label: "Increment", value: "1", mono: true },
        { label: "Start", value: "1", mono: true },
        { label: "Min / Max", value: "1 / 9223372036854775807", mono: true },
        { label: "Cycle", value: "No" },
      ],
    },
    {
      name: "orders_id_seq",
      schema: "public",
      signature: "orders.id",
      detail: [
        { label: "Current Value", value: "6", mono: true, accent: true },
        { label: "Increment", value: "1", mono: true },
        { label: "Start", value: "1", mono: true },
        { label: "Min / Max", value: "1 / 9223372036854775807", mono: true },
        { label: "Cycle", value: "No" },
      ],
    },
  ],
  enums: [
    {
      name: "user_role",
      schema: "public",
      detail: [{ label: "Schema", value: "public", mono: true }],
      labels: ["admin", "editor", "viewer"],
    },
  ],
  extensions: [
    {
      name: "pgcrypto",
      schema: "public",
      signature: "1.3",
      detail: [
        { label: "Version", value: "1.3", mono: true, accent: true },
        { label: "Schema", value: "public", mono: true },
      ],
      note: "cryptographic functions",
    },
    {
      name: "pg_stat_statements",
      schema: "public",
      signature: "1.10",
      detail: [
        { label: "Version", value: "1.10", mono: true, accent: true },
        { label: "Schema", value: "public", mono: true },
      ],
      note: "track execution statistics of all SQL statements",
    },
  ],
};
