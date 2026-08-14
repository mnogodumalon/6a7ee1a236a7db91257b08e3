import { useState, useMemo, useCallback } from 'react';
import { format, parseISO, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday, subMonths, addMonths } from 'date-fns';
import { de } from 'date-fns/locale';
import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichTrainingstagbuch } from '@/lib/enrich';
import type { EnrichedTrainingstagbuch } from '@/types/enriched';
import type { Uebungskatalog } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { DashboardSkeleton, DashboardError } from '@/components/DashboardStates';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import {
  useRecordOverlayStack,
  RecordOverlayHost,
  RecordHeader,
} from '@/components/widgets/RecordView';
import { TrainingstagbuchDetails } from '@/components/details/TrainingstagbuchDetails';
import { UebungskatalogDetails } from '@/components/details/UebungskatalogDetails';
import { TrainingstagbuchDialog } from '@/components/dialogs/TrainingstagbuchDialog';
import { UebungskatalogDialog } from '@/components/dialogs/UebungskatalogDialog';
import type { TrainingstagbuchDialogDefaults } from '@/components/dialogs/TrainingstagbuchDialog';
import type { UebungskatalogDialogDefaults } from '@/components/dialogs/UebungskatalogDialog';
import { AI_PHOTO_SCAN } from '@/config/ai-features';
import {
  IconPlus, IconBarbell, IconChevronLeft, IconChevronRight,
  IconFlame, IconTrendingUp, IconDumbbell, IconCalendarStats,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ConfirmDialog';

type OverlayItem =
  | { type: 'trainingstagbuch'; id: string }
  | { type: 'uebungskatalog'; id: string };

export default function DashboardOverview() {
  const clock = useClock();

  const {
    uebungskatalog, trainingstagbuch,
    uebungskatalogMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const enrichedTrainingstagbuch = enrichTrainingstagbuch(trainingstagbuch, { uebungskatalogMap });

  const overlay = useRecordOverlayStack<OverlayItem>();

  // Dialogs
  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaults, setCreateDefaults] = useState<TrainingstagbuchDialogDefaults | undefined>(undefined);
  const [editRecord, setEditRecord] = useState<EnrichedTrainingstagbuch | null>(null);
  const [editUebung, setEditUebung] = useState<Uebungskatalog | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  // Heatmap month navigation
  const [heatmapMonth, setHeatmapMonth] = useState<Date>(() => startOfMonth(new Date()));

  // Quick-select exercise for 2-tap flow
  const [selectedUebungId, setSelectedUebungId] = useState<string | null>(null);

  // ─── Heatmap data ──────────────────────────────────────────────────────────
  const heatmapDays = useMemo(() => {
    const start = startOfMonth(heatmapMonth);
    const end = endOfMonth(heatmapMonth);
    const days = eachDayOfInterval({ start, end });
    return days.map(day => {
      const dayKey = format(day, 'yyyy-MM-dd');
      const sätze = trainingstagbuch.filter(r => {
        if (!r.fields.datum_uhrzeit) return false;
        try {
          const d = r.fields.datum_uhrzeit.slice(0, 10);
          return d === dayKey;
        } catch { return false; }
      });
      return { day, dayKey, count: sätze.length };
    });
  }, [trainingstagbuch, heatmapMonth]);

  const maxSätzePerDay = useMemo(() => Math.max(...heatmapDays.map(d => d.count), 1), [heatmapDays]);

  // ─── KPI derivations ───────────────────────────────────────────────────────
  const todayKey = format(clock, 'yyyy-MM-dd');

  const sätzeHeute = useMemo(() =>
    trainingstagbuch.filter(r => r.fields.datum_uhrzeit?.slice(0, 10) === todayKey),
    [trainingstagbuch, todayKey]);

  const dieseWocheSätze = useMemo(() => {
    const weekStart = format(new Date(clock.getFullYear(), clock.getMonth(), clock.getDate() - clock.getDay() + 1), 'yyyy-MM-dd');
    return trainingstagbuch.filter(r => (r.fields.datum_uhrzeit?.slice(0, 10) ?? '') >= weekStart);
  }, [trainingstagbuch, clock]);

  // Kraft-Fortschritt: für jede Übung den max Gewicht diesen Monat vs. letzten Monat
  const kraftFortschritt = useMemo(() => {
    const thisMonthStart = format(startOfMonth(clock), 'yyyy-MM-dd');
    const lastMonthStart = format(startOfMonth(subMonths(clock, 1)), 'yyyy-MM-dd');
    const lastMonthEnd = format(endOfMonth(subMonths(clock, 1)), 'yyyy-MM-dd');

    let gewinne = 0;
    let uebungenMitFortschritt = 0;

    uebungskatalog.forEach(u => {
      const thisMonthRecords = trainingstagbuch.filter(r =>
        extractRecordId(r.fields.uebung) === u.record_id &&
        (r.fields.datum_uhrzeit?.slice(0, 10) ?? '') >= thisMonthStart
      );
      const lastMonthRecords = trainingstagbuch.filter(r => {
        const d = r.fields.datum_uhrzeit?.slice(0, 10) ?? '';
        return extractRecordId(r.fields.uebung) === u.record_id &&
          d >= lastMonthStart && d <= lastMonthEnd;
      });
      if (thisMonthRecords.length === 0 || lastMonthRecords.length === 0) return;
      const thisMax = Math.max(...thisMonthRecords.map(r => r.fields.gewicht_kg ?? 0));
      const lastMax = Math.max(...lastMonthRecords.map(r => r.fields.gewicht_kg ?? 0));
      if (lastMax > 0 && thisMax > lastMax) {
        gewinne += ((thisMax - lastMax) / lastMax) * 100;
        uebungenMitFortschritt++;
      }
    });
    return uebungenMitFortschritt > 0 ? Math.round(gewinne / uebungenMitFortschritt) : 0;
  }, [trainingstagbuch, uebungskatalog, clock]);

  // Trainingstreak
  const streak = useMemo(() => {
    const trainedDays = new Set(
      trainingstagbuch
        .filter(r => r.fields.datum_uhrzeit)
        .map(r => r.fields.datum_uhrzeit!.slice(0, 10))
    );
    let count = 0;
    let check = new Date(clock);
    // If no training today, start checking from yesterday
    if (!trainedDays.has(format(check, 'yyyy-MM-dd'))) {
      check = new Date(check.getTime() - 86400000);
    }
    while (trainedDays.has(format(check, 'yyyy-MM-dd'))) {
      count++;
      check = new Date(check.getTime() - 86400000);
    }
    return count;
  }, [trainingstagbuch, clock]);

  // Recent sets for WorkList
  const recentSätze = useMemo(() =>
    [...enrichedTrainingstagbuch]
      .sort((a, b) => (b.fields.datum_uhrzeit ?? '').localeCompare(a.fields.datum_uhrzeit ?? ''))
      .slice(0, 8),
    [enrichedTrainingstagbuch]);

  // Context greeting line
  const contextLine = useMemo(() => {
    if (trainingstagbuch.length === 0) return 'Leg los — trag deinen ersten Satz ein!';
    const todayUebungen = [...new Set(
      sätzeHeute.map(r => {
        const id = extractRecordId(r.fields.uebung);
        return id ? (uebungskatalogMap.get(id)?.fields.name ?? '') : '';
      }).filter(Boolean)
    )];
    if (sätzeHeute.length > 0) {
      return `Heute ${sätzeHeute.length} Satz${sätzeHeute.length !== 1 ? 'ze' : ''} — ${namen(todayUebungen)} trainiert.`;
    }
    if (streak > 0) return `${streak} Tage Streak — heute noch nichts eingetragen.`;
    return 'Bereit für das nächste Training?';
  }, [sätzeHeute, trainingstagbuch.length, streak, uebungskatalogMap]);

  // ─── Write helpers ─────────────────────────────────────────────────────────
  const handleCreateSatz = useCallback(async (fields: EnrichedTrainingstagbuch['fields']) => {
    await LivingAppsService.createTrainingstagbuchEntry(fields);
    fetchAll();
    undoToast('Satz eingetragen');
  }, [fetchAll]);

  const handleUpdateSatz = useCallback(async (id: string, fields: EnrichedTrainingstagbuch['fields']) => {
    const snapshot = trainingstagbuch.find(r => r.record_id === id);
    await LivingAppsService.updateTrainingstagbuchEntry(id, fields);
    fetchAll();
    undoToast('Satz aktualisiert', async () => {
      if (snapshot) await LivingAppsService.updateTrainingstagbuchEntry(id, snapshot.fields);
      fetchAll();
    });
  }, [fetchAll, trainingstagbuch]);

  const handleDeleteSatz = useCallback(async () => {
    if (!deleteTarget) return;
    const id = deleteTarget;
    setDeleteTarget(null);
    await LivingAppsService.deleteTrainingstagbuchEntry(id);
    fetchAll();
    undoToast('Satz gelöscht');
  }, [deleteTarget, fetchAll]);

  // ─── All hooks above early returns ─────────────────────────────────────────
  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  // ─── Helpers for heatmap intensity ─────────────────────────────────────────
  const heatIntensity = (count: number): string => {
    if (count === 0) return 'bg-muted';
    const ratio = count / maxSätzePerDay;
    if (ratio < 0.25) return 'bg-primary/25';
    if (ratio < 0.5) return 'bg-primary/45';
    if (ratio < 0.75) return 'bg-primary/65';
    return 'bg-primary/90';
  };

  const firstDayOfWeek = heatmapDays[0]?.day ? (heatmapDays[0].day.getDay() + 6) % 7 : 0;
  const monthName = format(heatmapMonth, 'MMMM yyyy', { locale: de });
  const heatmapTrainingDays = heatmapDays.filter(d => d.count > 0).length;
  const heatmapSätze = heatmapDays.reduce((s, d) => s + d.count, 0);

  return (
    <>
      {/* Page header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground truncate">{gruss(clock)} FitTrack</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{contextLine}</p>
        </div>
        <Button
          onClick={() => {
            setCreateDefaults({
              datum_uhrzeit: format(clock, "yyyy-MM-dd'T'HH:mm"),
              uebung: selectedUebungId ?? undefined,
            });
            setCreateOpen(true);
          }}
          className="shrink-0"
          size="sm"
        >
          <IconPlus size={16} className="shrink-0 mr-1" />
          Satz
        </Button>
      </div>

      <DashboardGrid
        variant="wide"
        kpis={
          <StatStrip>
            <StatStripItem
              title="Heute"
              value={sätzeHeute.length}
              icon={<IconBarbell size={14} />}
              tone={sätzeHeute.length > 0 ? 'success' : 'default'}
            />
            <StatStripItem
              title="Diese Woche"
              value={dieseWocheSätze.length}
              icon={<IconCalendarStats size={14} />}
              tone={dieseWocheSätze.length > 0 ? 'primary' : 'default'}
            />
            <StatStripItem
              title="Streak"
              value={streak > 0 ? `${streak} T.` : '—'}
              icon={<IconFlame size={14} />}
              tone={streak >= 3 ? 'warning' : 'default'}
            />
            <StatStripItem
              title="Kraft +Ø"
              value={kraftFortschritt > 0 ? `+${kraftFortschritt}%` : '—'}
              icon={<IconTrendingUp size={14} />}
              tone={kraftFortschritt > 0 ? 'success' : 'default'}
            />
          </StatStrip>
        }
        primary={
          <div className="space-y-4">
            {/* ── Schnell-Erfassung: 2-Tap auf Mobile ── */}
            <div className="rounded-xl border border-border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <IconDumbbell size={16} className="shrink-0 text-primary" />
                Schnell erfassen
              </h2>
              {uebungskatalog.length === 0 ? (
                <div className="text-center py-6">
                  <IconBarbell size={40} className="mx-auto text-muted-foreground mb-2" stroke={1.5} />
                  <p className="text-sm text-muted-foreground mb-3">Noch keine Übungen im Katalog.</p>
                  <Button size="sm" variant="outline" onClick={() => setEditUebung({} as Uebungskatalog)}>
                    Erste Übung anlegen
                  </Button>
                </div>
              ) : (
                <>
                  {/* Tap 1: Übung wählen */}
                  <p className="text-xs text-muted-foreground mb-2">1. Übung wählen</p>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {uebungskatalog.map(u => (
                      <button
                        key={u.record_id}
                        onClick={() => setSelectedUebungId(prev => prev === u.record_id ? null : u.record_id)}
                        className={[
                          'px-3 py-1.5 rounded-full text-sm font-medium border transition-colors',
                          selectedUebungId === u.record_id
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background text-foreground border-border hover:bg-muted',
                        ].join(' ')}
                      >
                        {u.fields.name}
                      </button>
                    ))}
                  </div>
                  {/* Tap 2: Satz eintragen */}
                  <p className="text-xs text-muted-foreground mb-2">2. Satz eintragen</p>
                  <Button
                    className="w-full"
                    disabled={!selectedUebungId}
                    onClick={() => {
                      setCreateDefaults({
                        datum_uhrzeit: format(clock, "yyyy-MM-dd'T'HH:mm"),
                        uebung: selectedUebungId ?? undefined,
                      });
                      setCreateOpen(true);
                    }}
                  >
                    <IconPlus size={16} className="mr-2 shrink-0" />
                    {selectedUebungId
                      ? `Satz für "${uebungskatalogMap.get(selectedUebungId)?.fields.name ?? ''}" eintragen`
                      : 'Übung wählen, dann eintragen'}
                  </Button>
                </>
              )}
            </div>

            {/* ── Monats-Heatmap ── */}
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <IconCalendarStats size={16} className="shrink-0 text-primary" />
                  <h2 className="text-sm font-semibold text-foreground capitalize">{monthName}</h2>
                  <span className="text-xs text-muted-foreground">
                    {heatmapTrainingDays} Trainingstage · {heatmapSätze} Sätze
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setHeatmapMonth(m => startOfMonth(subMonths(m, 1)))}
                    className="p-1 rounded hover:bg-muted transition-colors"
                    aria-label="Vorheriger Monat"
                  >
                    <IconChevronLeft size={16} />
                  </button>
                  <button
                    onClick={() => setHeatmapMonth(m => startOfMonth(addMonths(m, 1)))}
                    className="p-1 rounded hover:bg-muted transition-colors"
                    aria-label="Nächster Monat"
                  >
                    <IconChevronRight size={16} />
                  </button>
                </div>
              </div>
              {/* Weekday labels */}
              <div className="grid grid-cols-7 gap-1 mb-1">
                {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => (
                  <div key={d} className="text-center text-xs text-muted-foreground font-medium">{d}</div>
                ))}
              </div>
              {/* Day cells */}
              <div className="grid grid-cols-7 gap-1">
                {/* Empty cells for offset */}
                {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                  <div key={`empty-${i}`} />
                ))}
                {heatmapDays.map(({ day, count }) => {
                  const isT = isToday(day);
                  return (
                    <button
                      key={format(day, 'yyyy-MM-dd')}
                      className={[
                        'aspect-square rounded-md text-xs font-medium flex items-center justify-center transition-colors',
                        heatIntensity(count),
                        isT ? 'ring-2 ring-primary ring-offset-1' : '',
                        count > 0 ? 'cursor-pointer hover:opacity-80' : 'cursor-default',
                        count > 0 ? 'text-foreground' : 'text-muted-foreground',
                      ].join(' ')}
                      title={count > 0 ? `${format(day, 'd. MMM', { locale: de })}: ${count} Satz${count !== 1 ? 'ze' : ''}` : format(day, 'd. MMM', { locale: de })}
                      onClick={() => {
                        if (count === 0) return;
                        // Open create dialog pre-filled for this day
                        setCreateDefaults({
                          datum_uhrzeit: format(day, "yyyy-MM-dd'T'HH:mm"),
                          uebung: selectedUebungId ?? undefined,
                        });
                        setCreateOpen(true);
                      }}
                    >
                      {format(day, 'd')}
                    </button>
                  );
                })}
              </div>
              {/* Legend */}
              <div className="flex items-center gap-2 mt-3 justify-end">
                <span className="text-xs text-muted-foreground">Wenig</span>
                {[0, 0.2, 0.5, 0.8, 1].map((r, i) => (
                  <div
                    key={i}
                    className={[
                      'w-4 h-4 rounded-sm',
                      r === 0 ? 'bg-muted' : r < 0.3 ? 'bg-primary/25' : r < 0.55 ? 'bg-primary/45' : r < 0.85 ? 'bg-primary/65' : 'bg-primary/90',
                    ].join(' ')}
                  />
                ))}
                <span className="text-xs text-muted-foreground">Viel</span>
              </div>
            </div>

            {/* ── Kraft-Fortschritt pro Übung ── */}
            {uebungskatalog.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-4">
                <h2 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                  <IconTrendingUp size={16} className="shrink-0 text-primary" />
                  Kraftentwicklung (Maximalgewicht je Übung)
                </h2>
                <div className="space-y-3">
                  {uebungskatalog.map(u => {
                    const records = trainingstagbuch.filter(r =>
                      extractRecordId(r.fields.uebung) === u.record_id && r.fields.gewicht_kg != null
                    ).sort((a, b) => (a.fields.datum_uhrzeit ?? '').localeCompare(b.fields.datum_uhrzeit ?? ''));

                    if (records.length === 0) return null;

                    const maxEver = Math.max(...records.map(r => r.fields.gewicht_kg ?? 0));
                    const firstMax = records[0].fields.gewicht_kg ?? 0;
                    const latestMax = records[records.length - 1].fields.gewicht_kg ?? 0;
                    const prozent = firstMax > 0 ? Math.round(((latestMax - firstMax) / firstMax) * 100) : 0;

                    return (
                      <div key={u.record_id} className="flex items-center gap-3 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-sm font-medium truncate">{u.fields.name}</span>
                            <span className={['text-sm font-semibold shrink-0', prozent > 0 ? 'text-green-600' : prozent < 0 ? 'text-destructive' : 'text-muted-foreground'].join(' ')}>
                              {prozent > 0 ? '+' : ''}{prozent}%
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-muted rounded-full h-1.5 overflow-hidden">
                              <div
                                className="bg-primary h-full rounded-full transition-all"
                                style={{ width: maxEver > 0 ? `${(latestMax / maxEver) * 100}%` : '0%' }}
                              />
                            </div>
                            <span className="text-xs text-muted-foreground shrink-0">{latestMax} kg</span>
                          </div>
                        </div>
                      </div>
                    );
                  }).filter(Boolean)}
                </div>
              </div>
            )}
          </div>
        }
        aside={
          <>
            <WorkList
              title="Letzte Sätze"
              items={recentSätze.map(r => ({
                id: r.record_id,
                title: r.uebungName || 'Unbekannte Übung',
                secondLine: (
                  <span className="text-muted-foreground text-xs">
                    {r.fields.gewicht_kg != null ? `${r.fields.gewicht_kg} kg` : '—'}
                    {' · '}
                    {r.fields.wiederholungen != null ? `${r.fields.wiederholungen} Reps` : '—'}
                    {' · '}
                    {r.fields.datum_uhrzeit
                      ? format(parseISO(r.fields.datum_uhrzeit), 'dd.MM. HH:mm', { locale: de })
                      : '—'}
                  </span>
                ),
                action: {
                  label: '✏️',
                  onClick: () => setEditRecord(r),
                },
              }))}
              onItemClick={id => overlay.replace({ type: 'trainingstagbuch', id })}
              empty={{
                text: 'Noch kein Training — leg jetzt los!',
                action: {
                  label: 'Satz eintragen',
                  onClick: () => {
                    setCreateDefaults({ datum_uhrzeit: format(clock, "yyyy-MM-dd'T'HH:mm") });
                    setCreateOpen(true);
                  },
                },
              }}
            />
            <WorkList
              title="Übungskatalog"
              items={uebungskatalog.map(u => ({
                id: u.record_id,
                title: u.fields.name ?? '—',
                secondLine: (
                  <span className="text-muted-foreground text-xs">
                    {u.fields.muskelgruppe?.label ?? '—'}
                  </span>
                ),
                action: {
                  label: '+',
                  onClick: () => {
                    setSelectedUebungId(u.record_id);
                    setCreateDefaults({
                      datum_uhrzeit: format(clock, "yyyy-MM-dd'T'HH:mm"),
                      uebung: u.record_id,
                    });
                    setCreateOpen(true);
                  },
                },
              }))}
              onItemClick={id => overlay.replace({ type: 'uebungskatalog', id })}
              empty={{
                text: 'Noch keine Übungen — erstell deinen Katalog.',
                action: {
                  label: 'Übung anlegen',
                  onClick: () => setEditUebung({} as Uebungskatalog),
                },
              }}
            />
          </>
        }
      />

      {/* ── Create/Edit Trainingstagbuch Dialog ── */}
      <TrainingstagbuchDialog
        open={createOpen}
        onClose={() => { setCreateOpen(false); setCreateDefaults(undefined); }}
        onSubmit={async (fields) => {
          await handleCreateSatz(fields);
        }}
        defaultValues={createDefaults}
        uebungskatalogList={uebungskatalog}
        enablePhotoScan={AI_PHOTO_SCAN['Trainingstagbuch']}
      />

      <TrainingstagbuchDialog
        open={!!editRecord}
        onClose={() => setEditRecord(null)}
        onSubmit={async (fields) => {
          if (editRecord) await handleUpdateSatz(editRecord.record_id, fields);
        }}
        defaultValues={editRecord?.fields}
        recordId={editRecord?.record_id}
        uebungskatalogList={uebungskatalog}
        enablePhotoScan={AI_PHOTO_SCAN['Trainingstagbuch']}
      />

      {/* ── Create/Edit Uebungskatalog Dialog ── */}
      <UebungskatalogDialog
        open={!!editUebung}
        onClose={() => setEditUebung(null)}
        onSubmit={async (fields) => {
          if (editUebung && editUebung.record_id) {
            await LivingAppsService.updateUebungskatalogEntry(editUebung.record_id, fields);
          } else {
            await LivingAppsService.createUebungskatalogEntry(fields);
          }
          fetchAll();
          undoToast(editUebung?.record_id ? 'Übung aktualisiert' : 'Übung angelegt');
        }}
        defaultValues={editUebung?.fields}
        recordId={editUebung?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Uebungskatalog']}
      />

      {/* ── Delete Confirm ── */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Satz löschen"
        description="Diesen Satz wirklich löschen?"
        onConfirm={handleDeleteSatz}
        onClose={() => setDeleteTarget(null)}
      />

      {/* ── Record Overlay ── */}
      <RecordOverlayHost
        overlay={overlay}
        render={top => {
          if (top.type === 'trainingstagbuch') {
            const rec = trainingstagbuch.find(r => r.record_id === top.id);
            if (!rec) return null;
            const uebungTarget = uebungskatalogMap.get(extractRecordId(rec.fields.uebung) ?? '');
            return (
              <>
                <RecordHeader
                  title={uebungTarget?.fields.name ?? 'Trainingsset'}
                  subtitle={rec.fields.datum_uhrzeit
                    ? format(parseISO(rec.fields.datum_uhrzeit), 'dd.MM.yyyy HH:mm', { locale: de })
                    : undefined}
                />
                <TrainingstagbuchDetails
                  record={rec}
                  uebungskatalogList={uebungskatalog}
                  onOpenUebungskatalog={u => overlay.push({ type: 'uebungskatalog', id: u.record_id })}
                />
              </>
            );
          }
          if (top.type === 'uebungskatalog') {
            const rec = uebungskatalog.find(r => r.record_id === top.id);
            if (!rec) return null;
            return (
              <>
                <RecordHeader
                  title={rec.fields.name ?? 'Übung'}
                  subtitle={rec.fields.muskelgruppe?.label}
                />
                <UebungskatalogDetails
                  record={rec}
                  trainingstagbuchList={trainingstagbuch}
                  onOpenTrainingstagbuch={r => overlay.push({ type: 'trainingstagbuch', id: r.record_id })}
                  onAddTrainingstagbuch={() => {
                    setCreateDefaults({
                      datum_uhrzeit: format(clock, "yyyy-MM-dd'T'HH:mm"),
                      uebung: rec.record_id,
                    });
                    setCreateOpen(true);
                    overlay.close();
                  }}
                />
              </>
            );
          }
          return null;
        }}
        onEdit={top => {
          if (top.type === 'trainingstagbuch') {
            const rec = enrichedTrainingstagbuch.find(r => r.record_id === top.id);
            if (rec) { setEditRecord(rec); overlay.close(); }
          }
          if (top.type === 'uebungskatalog') {
            const rec = uebungskatalog.find(r => r.record_id === top.id);
            if (rec) { setEditUebung(rec); overlay.close(); }
          }
        }}
        footer={top => {
          if (top.type === 'trainingstagbuch') {
            return {
              label: 'Satz löschen',
              onClick: () => { setDeleteTarget(top.id); overlay.close(); },
            };
          }
          return undefined;
        }}
      />
    </>
  );
}
