import { lookupLabel } from '@/i18n';

// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
/** A raw record URL (applookup reference). NEVER render this directly
 *  in JSX — it is a URL, not a display value. Show the enriched `*Name`
 *  field or resolve it via the entity map instead. Assignable to/from
 *  string everywhere; the `& {}` keeps the alias NAME visible in tsc
 *  error messages (a plain primitive alias gets normalized away). */
export type RecordUrl = string & {};
export type GeoLocation = { lat: number; long: number; info?: string };
/** A geo value as the REST API takes it on WRITE: `info` is required there
 *  (400 illegal_field_value "must contain the key 'info'" without it). A point
 *  nobody named — the device's position, a map click — is named by its
 *  coordinates. Every write path calls this (service, public client); anything
 *  that is not a point passes through untouched. */
export function geoForWire(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const g = v as { lat?: unknown; long?: unknown; info?: unknown };
  if (typeof g.lat !== 'number' || typeof g.long !== 'number') return v;
  if (typeof g.info === 'string' && g.info.trim()) return v;
  return { ...g, info: `${g.lat.toFixed(5)}, ${g.long.toFixed(5)}` };
}

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Uebungskatalog {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    name?: string;
    muskelgruppe?: LookupValue;
    notizen?: string;
  };
}

export interface Trainingstagbuch {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    uebung?: RecordUrl; // applookup -> URL zu 'Uebungskatalog' Record
    datum_uhrzeit?: string; // Format: YYYY-MM-DD oder ISO String
    gewicht_kg?: number;
    wiederholungen?: number;
    satz_notiz?: string;
  };
}

export const APP_IDS = {
  UEBUNGSKATALOG: '6a7ee1200fc9e82cd22e9eb1',
  TRAININGSTAGBUCH: '6a7ee128b2e43ecc22c352e3',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'uebungskatalog': {
    muskelgruppe: [{ key: "brust", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "brust") ?? "Brust"; } }, { key: "ruecken", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "ruecken") ?? "Rücken"; } }, { key: "schultern", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "schultern") ?? "Schultern"; } }, { key: "bizeps", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "bizeps") ?? "Bizeps"; } }, { key: "trizeps", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "trizeps") ?? "Trizeps"; } }, { key: "beine", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "beine") ?? "Beine"; } }, { key: "gesaess", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "gesaess") ?? "Gesäß"; } }, { key: "bauch", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "bauch") ?? "Bauch"; } }, { key: "ganzkoerper", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "ganzkoerper") ?? "Ganzkörper"; } }, { key: "sonstiges", get label() { return lookupLabel('uebungskatalog', 'muskelgruppe', "sonstiges") ?? "Sonstiges"; } }],
  },
};

// Optimistic LookupValue writes: never re-type a label — resolve the schema
// option instead (its label is a locale-aware getter; falls back to the key).
// WRONG: status: { key: 'offen', label: 'Offen' }   (frozen in one language)
// RIGHT: status: lookupOption('<appKey>', 'status', 'offen')
export function lookupOption(app: string, field: string, key: string): LookupValue {
  return LOOKUP_OPTIONS[app]?.[field]?.find(o => o.key === key) ?? { key, label: key };
}

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'uebungskatalog': {
    'name': 'string/text',
    'muskelgruppe': 'lookup/select',
    'notizen': 'string/textarea',
  },
  'trainingstagbuch': {
    'uebung': 'applookup/select',
    'datum_uhrzeit': 'date/datetimeminute',
    'gewicht_kg': 'number',
    'wiederholungen': 'number',
    'satz_notiz': 'string/text',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateUebungskatalog = StripLookup<Uebungskatalog['fields']>;
export type CreateTrainingstagbuch = StripLookup<Trainingstagbuch['fields']>;