import type { EnrichedTrainingstagbuch } from '@/types/enriched';
import type { Trainingstagbuch, Uebungskatalog } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface TrainingstagbuchMaps {
  uebungskatalogMap: Map<string, Uebungskatalog>;
}

export function enrichTrainingstagbuch(
  trainingstagbuch: Trainingstagbuch[],
  maps: TrainingstagbuchMaps
): EnrichedTrainingstagbuch[] {
  return trainingstagbuch.map(r => ({
    ...r,
    uebungName: resolveDisplay(r.fields.uebung, maps.uebungskatalogMap, 'name'),
  }));
}
