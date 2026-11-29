/**
 * The Queries panel's Saved tab: the statements filed under a name and a folder.
 *
 * Split out of `demoData` for the same reason as `demoObjects`: it is read only by
 * `panels/QueryPanel.tsx`, a deferred panel, so it belongs to that panel's chunk
 * rather than to the page's initial graph. Each row's text *is* a statement from
 * `demoData`'s catalogue referenced by index, so a saved query loads something the
 * demo can actually answer. Read by `panels/QueryPanel.tsx`.
 */
import { demoQueries } from "./demoData";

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
