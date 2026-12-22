import type { Trainingstagbuch, Uebungskatalog } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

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
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const uebungTarget = uebungskatalogList.find(r => r.record_id === extractRecordId(record.fields.uebung));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('trainingstagbuch', 'datum_uhrzeit')} value={record.fields.datum_uhrzeit} format="datetime" />
        <RecordField label={fieldLabel('trainingstagbuch', 'gewicht_kg')} value={record.fields.gewicht_kg} format="text" />
        <RecordField label={fieldLabel('trainingstagbuch', 'wiederholungen')} value={record.fields.wiederholungen} format="text" />
        <RecordField label={fieldLabel('trainingstagbuch', 'satz_notiz')} value={record.fields.satz_notiz} format="text" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={1}>
        <RecordRelation
          label={fieldLabel('trainingstagbuch', 'uebung')}
          name={uebungTarget ? (displayNameOf('uebungskatalog', uebungTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={undefined}
          onClick={uebungTarget && onOpenUebungskatalog ? () => onOpenUebungskatalog!(uebungTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.TRAININGSTAGBUCH} recordId={record.record_id} readOnly={!perms.canWrite('trainingstagbuch')} />
    </>
  );
}
