// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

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
    uebung?: string; // applookup -> URL zu 'Uebungskatalog' Record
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
    muskelgruppe: [{ key: "brust", label: "Brust" }, { key: "ruecken", label: "Rücken" }, { key: "schultern", label: "Schultern" }, { key: "bizeps", label: "Bizeps" }, { key: "trizeps", label: "Trizeps" }, { key: "beine", label: "Beine" }, { key: "gesaess", label: "Gesäß" }, { key: "bauch", label: "Bauch" }, { key: "ganzkoerper", label: "Ganzkörper" }, { key: "sonstiges", label: "Sonstiges" }],
  },
};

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