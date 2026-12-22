import type { Uebungskatalog, Trainingstagbuch } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface UebungskatalogDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Uebungskatalog;
  /** 1:N „Trainingstagbuch" (uebung): VOLLE Liste — der Block filtert auf diesen Record. */
  trainingstagbuchList: Trainingstagbuch[];
  /** Zeilen-Klick → overlay.push auf das Trainingstagbuch-Detail (nie der Edit-Dialog). */
  onOpenTrainingstagbuch: (record: Trainingstagbuch) => void;
  /** Kontextuelles „+": öffnet den Trainingstagbuch-Dialog mit diesem Record vorgesetzt. */
  onAddTrainingstagbuch?: () => void;
}

export function UebungskatalogDetails({
  record,
  trainingstagbuchList,
  onOpenTrainingstagbuch,
  onAddTrainingstagbuch,
}: UebungskatalogDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('uebungskatalog', 'name')} value={record.fields.name} format="text" />
        <RecordField label={fieldLabel('uebungskatalog', 'muskelgruppe')} value={record.fields.muskelgruppe} format="pill" />
        <RecordField label={fieldLabel('uebungskatalog', 'notizen')} value={record.fields.notizen} format="longtext" className="md:col-span-2" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('trainingstagbuch')}
        items={trainingstagbuchList.filter(r => extractRecordId(r.fields.uebung) === record.record_id)}
        map={r => ({ name: displayNameOf('trainingstagbuch', r.fields as Record<string, unknown>) || appLabel('trainingstagbuch'), meta: displayPart(r.fields.datum_uhrzeit) })}
        onOpen={onOpenTrainingstagbuch}
        onAdd={onAddTrainingstagbuch}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.UEBUNGSKATALOG} recordId={record.record_id} readOnly={!perms.canWrite('uebungskatalog')} />
    </>
  );
}
