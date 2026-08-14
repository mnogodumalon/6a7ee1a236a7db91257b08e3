import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ['uebung', 'datum_uhrzeit', { row: ['gewicht_kg', 'wiederholungen'], cols: '1fr 1fr' }, 'satz_notiz'],
  defaults: {
    'datum_uhrzeit': { kind: 'today', withTime: true },
    'gewicht_kg': { kind: 'literal', value: 1 },
    'wiederholungen': { kind: 'literal', value: 1 },
  },
  computed: {},
};

export const computedDeps: Record<string, string[]> = {};

export const computedApplookupRefs: Record<string, { lookupKey: string }[]> = {};
