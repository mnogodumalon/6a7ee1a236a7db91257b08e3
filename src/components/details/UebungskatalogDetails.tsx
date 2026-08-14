import type { Uebungskatalog, Trainingstagbuch } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { SatelliteSection } from '@/components/SatelliteSection';

export interface UebungskatalogDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Uebungskatalog;
  /** 1:N „Trainingstagbuch": VOLLE Liste — der Block filtert auf diesen Record. */
  trainingstagbuchList: Trainingstagbuch[];
  /** Zeilen-Klick → overlay.push auf das Trainingstagbuch-Detail (nie der Edit-Dialog). */
  onOpenTrainingstagbuch: (record: Trainingstagbuch) => void;
  /** Kontextuelles „+": öffnet den Trainingstagbuch-Dialog mit diesem Record vorgesetzt. */
  onAddTrainingstagbuch: () => void;
}

export function UebungskatalogDetails({
  record,
  trainingstagbuchList,
  onOpenTrainingstagbuch,
  onAddTrainingstagbuch,
}: UebungskatalogDetailsProps) {
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Übungsname" value={record.fields.name} format="text" />
        <RecordField label="Muskelgruppe" value={record.fields.muskelgruppe} format="pill" />
        <RecordField label="Hinweise zur Übung" value={record.fields.notizen} format="longtext" className="md:col-span-2" />
      </RecordSection>

      <SatelliteSection
        title="Trainingstagbuch"
        items={trainingstagbuchList.filter(r => extractRecordId(r.fields.uebung) === record.record_id)}
        map={r => ({ name: r.fields.satz_notiz ?? 'Trainingstagbuch', meta: r.fields.datum_uhrzeit })}
        onOpen={onOpenTrainingstagbuch}
        onAdd={onAddTrainingstagbuch}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.UEBUNGSKATALOG} recordId={record.record_id} />
    </>
  );
}
