import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ['uebung', 'datum_uhrzeit', 'gewicht_kg', 'wiederholungen', 'satz_notiz'],
  defaults: {
    'datum_uhrzeit': { kind: 'today', withTime: true },
    'gewicht_kg': { kind: 'literal', value: 0 },
    'wiederholungen': { kind: 'literal', value: 1 },
  },
  computed: {
    '_trainingsvolumen': { op: 'mul', left: { kind: 'field', key: 'gewicht_kg' }, right: { kind: 'field', key: 'wiederholungen' } },
  },
};

export const computedDeps: Record<string, string[]> = {};

export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
