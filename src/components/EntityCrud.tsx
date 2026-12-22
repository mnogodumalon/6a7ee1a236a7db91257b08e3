/**
 * EntityCrud — pre-generated CRUD + overlay plumbing for the dashboard.
 * Compose it; NEVER re-roll dialog state, submit handlers, an overlay stack
 * or a RecordOverlayHost in the page — this file owns all of it.
 *
 * API at a glance:
 *   const data = useDashboardData();
 *   const crud = useEntityCrud(data, {
 *     // optional — the ONE semantic slot on the overlay: the record's next
 *     // workflow step. Return undefined for types without one.
 *     footer: (top) => top.type === 'uebungskatalog'
 *       ? { label: …, onClick: () => … }
 *       : undefined,
 *   });
 *
 *   `top.type` is the SAME camelCase key as `crud.<entity>` — one spelling
 *   per entity, everywhere in this API.
 *   …
 *   crud.uebungskatalog.openCreate({ …defaults })   // create dialog, prefilled — defaults are
 *                                       // shape-tolerant: bare lookup keys / record ids are fine
 *   crud.uebungskatalog.openEdit(record)            // edit dialog (recordId + defaults wired)
 *   crud.uebungskatalog.openDetail(record)          // record overlay — pass the RAW record,
 *                                       // enrichment is resolved inside
 *   crud.overlay                         // RecordOverlayStack<OverlayItem> for drills:
 *                                       // push / pop / replace / close
 *   crud.enriched.uebungskatalog              // the display-ready array for EVERY entity —
 *                                       // Enriched* where relations exist, the raw array
 *                                       // otherwise. Reuse these; never call enrich*()
 *                                       // in the page, and never guess which entity has
 *                                       // one: they all do.
 *   {crud.surfaces}                      // render ONCE at the end of the page JSX:
 *                                       // all entity dialogs + the overlay host
 *
 * Built in (do NOT re-implement): optimistic update + Rückgängig counter-write
 * on edit, fetchAll-on-error, edit-from-overlay, and per-entity overlay bodies
 * (RecordHeader + <{Entity}Details> with every relation reachable and the
 * contextual "+" prefilled; list-field back-references additionally get a
 * "choose existing" picker that links an EXISTING record — built in, do not
 * re-roll). Drag writes (onEventDrop/onCardMove) stay YOURS:
 * optimistic setter first, PATCH in background, undoToast with counter-write.
 *
 * Overlay content per entity (the host renders these — you never compose
 * Details blocks yourself):
 *   uebungskatalog: name, muskelgruppe, notizen  ·  ← trainingstagbuch (list + contextual +)
 *   trainingstagbuch: uebung, datum_uhrzeit, gewicht_kg, wiederholungen, satz_notiz  ·  → uebungskatalog
 */
import { useState, useMemo, type ReactNode } from 'react';
import type { Uebungskatalog, Trainingstagbuch } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { enrichTrainingstagbuch } from '@/lib/enrich';
import type { EnrichedTrainingstagbuch } from '@/types/enriched';
import { useDashboardData } from '@/hooks/useDashboardData';
import {
  useRecordOverlayStack, RecordOverlayHost, RecordHeader,
  type RecordOverlayStack,
} from '@/components/widgets/RecordView';
import { UebungskatalogDialog, type UebungskatalogDialogDefaults } from '@/components/dialogs/UebungskatalogDialog';
import { UebungskatalogDetails } from '@/components/details/UebungskatalogDetails';
import { TrainingstagbuchDialog, type TrainingstagbuchDialogDefaults } from '@/components/dialogs/TrainingstagbuchDialog';
import { TrainingstagbuchDetails } from '@/components/details/TrainingstagbuchDetails';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { t, appLabel } from '@/i18n';
import { undoToast } from '@/lib/polish';
import { usePermissions } from '@/lib/permissions';
import { toast } from 'sonner';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import { displayNameOf, displayPart } from '@/lib/journey/rules';
import { formatDate } from '@/lib/formatters';

// The overlay union — one branch per entity, `record` typed the way the data
// flows: Enriched* where enrichment exists, the raw record type otherwise.
// The host resolves enrichment itself; pages pass raw records everywhere.
export type OverlayItem =
  | { type: 'uebungskatalog'; record: Uebungskatalog }
  | { type: 'trainingstagbuch'; record: EnrichedTrainingstagbuch };

/** The useDashboardData() return — pass it in, never re-fetch inside. */
export type EntityCrudData = ReturnType<typeof useDashboardData>;

export interface EntityCrudOptions {
  /** Per-type overlay footer — the record's next workflow step. */
  /** The action may return a sentence — the reason the step was NOT taken; the overlay shows it under the button. */
  footer?: (top: OverlayItem) => ReactNode | { label: ReactNode; onClick: () => void | string | Promise<void | string> } | undefined;
  placement?: 'side' | 'center';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface EntityCrudApi<TRecord, TDefaults> {
  /** Open the create dialog, optionally prefilled (shape-tolerant defaults). */
  openCreate: (defaults?: TDefaults) => void;
  /** Open the edit dialog for a record (recordId + defaults are wired). */
  openEdit: (record: TRecord) => void;
  /** Open the record overlay (raw record is fine — enrichment resolved inside). */
  openDetail: (record: TRecord) => void;
  /** May the signed-in user create/change records of this list? (the
   *  platform's rights — show a „+ Neu“ only when true; openCreate/openEdit
   *  refuse with a notice otherwise). */
  canWrite: boolean;
}

export interface EntityCrud {
  /** The overlay stack for drills: push / pop / replace / close. */
  overlay: RecordOverlayStack<OverlayItem>;
  /** Render ONCE at the end of the page JSX — all dialogs + the overlay host. */
  surfaces: ReactNode;
  uebungskatalog: EntityCrudApi<Uebungskatalog, UebungskatalogDialogDefaults>;
  trainingstagbuch: EntityCrudApi<Trainingstagbuch, TrainingstagbuchDialogDefaults>;
  /** The display-ready array per entity: Enriched* where an enrich function
   *  exists, the raw array otherwise. One key per entity so no page has to
   *  know which is which. Reuse these; never re-enrich in the page. */
  enriched: { uebungskatalog: Uebungskatalog[]; trainingstagbuch: EnrichedTrainingstagbuch[] };
}

export function useEntityCrud(data: EntityCrudData, options?: EntityCrudOptions): EntityCrud {
  const overlay = useRecordOverlayStack<OverlayItem>();
  // the platform's rights of the signed-in user (lib/permissions.ts) — unknown = allowed
  const perms = usePermissions();
  const refuse = () => { toast.error(t('perm_denied_title'), { description: t('perm_denied_desc') }); };
  const [uebungskatalogDialog, setUebungskatalogDialog] = useState<{ defaults?: UebungskatalogDialogDefaults; editing?: Uebungskatalog } | null>(null);
  const [trainingstagbuchDialog, setTrainingstagbuchDialog] = useState<{ defaults?: TrainingstagbuchDialogDefaults; editing?: Trainingstagbuch } | null>(null);
  const enrichedTrainingstagbuch = useMemo(() => enrichTrainingstagbuch(data.trainingstagbuch, { uebungskatalogMap: data.uebungskatalogMap }), [data.trainingstagbuch, data.uebungskatalogMap]);

  function detailUebungskatalog(record: Uebungskatalog, push = false) {
    const item: OverlayItem = { type: 'uebungskatalog', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitUebungskatalog(fields: Uebungskatalog['fields']) {
    const editing = uebungskatalogDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setUebungskatalog(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateUebungskatalogEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('uebungskatalog')} — ${t('crud_updated')}`, async () => {
        data.setUebungskatalog(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateUebungskatalogEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('uebungskatalog', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createUebungskatalogEntry(fields);
      undoToast(`${appLabel('uebungskatalog')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('uebungskatalog', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailTrainingstagbuch(record: Trainingstagbuch, push = false) {
    const rec = enrichedTrainingstagbuch.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'trainingstagbuch', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitTrainingstagbuch(fields: Trainingstagbuch['fields']) {
    const editing = trainingstagbuchDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setTrainingstagbuch(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateTrainingstagbuchEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('trainingstagbuch')} — ${t('crud_updated')}`, async () => {
        data.setTrainingstagbuch(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateTrainingstagbuchEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('trainingstagbuch', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createTrainingstagbuchEntry(fields);
      undoToast(`${appLabel('trainingstagbuch')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('trainingstagbuch', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  const surfaces = (
    <>
      <UebungskatalogDialog
        open={uebungskatalogDialog !== null}
        onClose={() => setUebungskatalogDialog(null)}
        onSubmit={submitUebungskatalog}
        defaultValues={uebungskatalogDialog?.defaults}
        recordId={uebungskatalogDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Uebungskatalog']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Uebungskatalog']}
      />
      <TrainingstagbuchDialog
        open={trainingstagbuchDialog !== null}
        onClose={() => setTrainingstagbuchDialog(null)}
        onSubmit={submitTrainingstagbuch}
        defaultValues={trainingstagbuchDialog?.defaults}
        recordId={trainingstagbuchDialog?.editing?.record_id}
        uebungskatalogList={data.uebungskatalog}
        enablePhotoScan={AI_PHOTO_SCAN['Trainingstagbuch']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Trainingstagbuch']}
      />
      <RecordOverlayHost
        overlay={overlay}
        placement={options?.placement}
        size={options?.size}
        footer={options?.footer}
        render={(top) => {
          if (top.type === 'uebungskatalog') {
            return (
              <>
                <RecordHeader title={displayNameOf('uebungskatalog', top.record.fields as Record<string, unknown>) || appLabel('uebungskatalog')} subtitle={undefined} />
                <UebungskatalogDetails
                  record={top.record}
                  trainingstagbuchList={data.trainingstagbuch}
                  onOpenTrainingstagbuch={(r) => detailTrainingstagbuch(r, true)}
                  onAddTrainingstagbuch={perms.canWrite('trainingstagbuch') ? () => setTrainingstagbuchDialog({ defaults: { uebung: createRecordUrl(APP_IDS.UEBUNGSKATALOG, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'trainingstagbuch') {
            return (
              <>
                <RecordHeader title={displayNameOf('trainingstagbuch', top.record.fields as Record<string, unknown>) || appLabel('trainingstagbuch')} subtitle={top.record.fields.datum_uhrzeit ? formatDate(top.record.fields.datum_uhrzeit) : undefined} />
                <TrainingstagbuchDetails
                  record={top.record}
                  uebungskatalogList={data.uebungskatalog}
                  onOpenUebungskatalog={(r) => detailUebungskatalog(r, true)}
                />
              </>
            );
          }
          return null;
        }}
        canEdit={(top) => {
          if (top.type === 'uebungskatalog') return perms.canWrite('uebungskatalog');
          if (top.type === 'trainingstagbuch') return perms.canWrite('trainingstagbuch');
          return true;
        }}
        onEdit={(top) => {
          overlay.close();
          if (top.type === 'uebungskatalog') setUebungskatalogDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'trainingstagbuch') setTrainingstagbuchDialog({ editing: top.record, defaults: top.record.fields });
        }}
      />
    </>
  );

  return {
    overlay,
    surfaces,
    uebungskatalog: {
      openCreate: (defaults?: UebungskatalogDialogDefaults) => (perms.canWrite('uebungskatalog') ? setUebungskatalogDialog({ defaults }) : refuse()),
      openEdit: (record: Uebungskatalog) => (perms.canWrite('uebungskatalog') ? setUebungskatalogDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Uebungskatalog) => detailUebungskatalog(record, false),
      canWrite: perms.canWrite('uebungskatalog'),
    },
    trainingstagbuch: {
      openCreate: (defaults?: TrainingstagbuchDialogDefaults) => (perms.canWrite('trainingstagbuch') ? setTrainingstagbuchDialog({ defaults }) : refuse()),
      openEdit: (record: Trainingstagbuch) => (perms.canWrite('trainingstagbuch') ? setTrainingstagbuchDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Trainingstagbuch) => detailTrainingstagbuch(record, false),
      canWrite: perms.canWrite('trainingstagbuch'),
    },
    enriched: { uebungskatalog: data.uebungskatalog, trainingstagbuch: enrichedTrainingstagbuch },
  };
}
