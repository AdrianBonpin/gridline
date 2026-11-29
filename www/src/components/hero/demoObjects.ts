/**
 * The demo's non-table objects: the functions, triggers, sequences, enums and
 * extensions the Objects panel lists.
 *
 * Split out of `demoData` for one reason: this is the only block of the demo's
 * content that **no eager module reads**. `panels/ObjectsPanel.tsx` is a deferred
 * panel, so Rollup parks this whole module — the object definitions and their SQL
 * source bodies, the largest part of the demo's payload — in that panel's chunk
 * instead of the page's initial graph. Read by `panels/ObjectsPanel.tsx` (and
 * `tour/objectsAndTools.test.tsx`). Do not re-merge it into `demoData`: the
 * imported demo data is read by the eager Home panel and the tour's workspace
 * hook, this is not, and `lib/panel-payload.test.ts` measures the difference.
 */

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
