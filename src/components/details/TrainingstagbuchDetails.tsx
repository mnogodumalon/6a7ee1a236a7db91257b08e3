import type { Trainingstagbuch, Uebungskatalog } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';

export interface TrainingstagbuchDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Trainingstagbuch;
  /** N:1-Ziel „Uebungskatalog": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  uebungskatalogList: Uebungskatalog[];
  /** Klick auf die Uebungskatalog-Relation → overlay.push auf dessen Detail. */
  onOpenUebungskatalog?: (record: Uebungskatalog) => void;
}

export function TrainingstagbuchDetails({
  record,
  uebungskatalogList,
  onOpenUebungskatalog,
}: TrainingstagbuchDetailsProps) {
  const uebungTarget = uebungskatalogList.find(r => r.record_id === extractRecordId(record.fields.uebung));
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Datum & Uhrzeit" value={record.fields.datum_uhrzeit} format="datetime" />
        <RecordField label="Gewicht (kg)" value={record.fields.gewicht_kg} format="text" />
        <RecordField label="Wiederholungen (Reps)" value={record.fields.wiederholungen} format="text" />
        <RecordField label="Notiz zum Satz" value={record.fields.satz_notiz} format="text" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title="Verknüpft" cols={1}>
        <RecordRelation
          label="Übung"
          name={uebungTarget?.fields.name ?? '—'}
          meta={undefined}
          onClick={uebungTarget && onOpenUebungskatalog ? () => onOpenUebungskatalog!(uebungTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.TRAININGSTAGBUCH} recordId={record.record_id} />
    </>
  );
}
