export type Owner = "gregor" | "hana";
export type FieldType = "number" | "duration" | "time" | "rating" | "yesno";
export type Agg = "mean" | "sum" | "count";
export type Group = "morning" | "day" | "evening";

export interface Field {
  id: string;
  name: string;
  type: FieldType;
  group: Group;
  /** How days combine into a week or month. */
  agg: Agg;
  unit?: string;
  decimals?: number;
  optional?: boolean;
  /** "hm": hours typed as hours and minutes. "add": amounts are added to the day's total. */
  input?: "hm" | "add";
  /** This value is a part of another field (deep sleep in hours slept). */
  partOf?: string;
  /** Show the latest value on cards instead of the 7-day average. */
  latest?: boolean;
  min?: number;
  max?: number;
}

export interface Target {
  op: "min" | "max";
  value: number;
  /** Value when the goal was set; gives progress for goals like reaching a weight. */
  start?: number;
  by?: string;
}

export interface Tracker {
  id: string;
  name: string;
  owner: Owner;
  visibility: "private" | "shared";
  fields: Field[];
  /** Field or derived value shown on cards and used for the target. */
  primary: string;
  /** "sum": total of all fields. "fast": eating window and overnight fast from the first and last fields. */
  derive?: "sum" | "fast";
  icon: string;
  colour: string;
  order: number;
  target?: Target;
  archived: boolean;
  updatedAt: string;
}

/** One value on one day. Times are minutes after midnight, yes/no is 1 or 0, null means cleared. */
export interface Entry {
  date: string;
  tracker: string;
  field: string;
  value: number | null;
  author: Owner;
  updatedAt: string;
}

export const entryKey = (e: Pick<Entry, "date" | "tracker" | "field">) => `${e.date}|${e.tracker}|${e.field}`;
