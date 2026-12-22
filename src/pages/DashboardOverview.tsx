// layout-opt-out: DashboardGrid doesn't fit a heatmap-first fitness tracker:
// the hero is a full-width monthly heatmap (intensity cells, not event bars),
// paired with a quick-log panel that must sit beside it on desktop but stacks
// below it on mobile. The wide+aside pattern would push the heatmap into a 2/3
// column which clips the 7-column grid. A manual flex/grid layout with explicit
// mobile stacking serves the use case better.

import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichTrainingstagbuch } from '@/lib/enrich';
import type { Uebungskatalog, Trainingstagbuch } from '@/types/app';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { formatDate, formatDateTime } from '@/lib/formatters';
import { DashboardSkeleton, DashboardError } from '@/components/DashboardStates';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import { useState, useMemo, useCallback } from 'react';
import { format, parseISO, startOfMonth, endOfMonth, eachDayOfInterval, getDay, subMonths, addMonths, isToday, isSameDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import {
  IconPlus, IconChevronLeft, IconChevronRight, IconDumbbell,
  IconFlame, IconTrendingUp, IconBarbell, IconTargetArrow,
  IconCheck, IconX,
} from '@tabler/icons-react';
import { TrainingstagbuchDialog } from '@/components/dialogs/TrainingstagbuchDialog';
import { UebungskatalogDialog } from '@/components/dialogs/UebungskatalogDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import {
  useRecordOverlayStack,
  RecordOverlayHost,
  RecordHeader,
} from '@/components/widgets/RecordView';
import { TrainingstagbuchDetails } from '@/components/details/TrainingstagbuchDetails';
import { UebungskatalogDetails } from '@/components/details/UebungskatalogDetails';
import { dateFnsLocale, tx } from '@/i18n';

type OverlayItem =
  | { type: 'training'; record: Trainingstagbuch }
  | { type: 'uebung'; record: Uebungskatalog };

export default function DashboardOverview() {
  const {
    uebungskatalog, trainingstagbuch,
    uebungskatalogMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const enrichedTrainingstagbuch = enrichTrainingstagbuch(trainingstagbuch, { uebungskatalogMap });

  const clock = useClock();

  // ── Heatmap navigation ──
  const [heatmapMonth, setHeatmapMonth] = useState<Date>(() => startOfMonth(new Date()));

  // ── Quick-log state: step 1 = pick exercise, step 2 = enter weight+reps ──
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [quickStep, setQuickStep] = useState<1 | 2>(1);
  const [selectedUebung, setSelectedUebung] = useState<Uebungskatalog | null>(null);
  const [quickGewicht, setQuickGewicht] = useState('');
  const [quickReps, setQuickReps] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  // ── Full dialog state ──
  const [trainDialogOpen, setTrainDialogOpen] = useState(false);
  const [uebungDialogOpen, setUebungDialogOpen] = useState(false);
  const [editingTraining, setEditingTraining] = useState<Trainingstagbuch | null>(null);
  const [editingUebung, setEditingUebung] = useState<Uebungskatalog | null>(null);
  const [prefillUebung, setPrefillUebung] = useState<string | undefined>(undefined);

  // ── Overlay stack ──
  const overlay = useRecordOverlayStack<OverlayItem>();

  // ── Quick-log handlers ──
  const openQuickLog = useCallback(() => {
    setQuickStep(1);
    setSelectedUebung(null);
    setQuickGewicht('');
    setQuickReps('');
    setQuickLogOpen(true);
  }, []);

  const closeQuickLog = useCallback(() => {
    setQuickLogOpen(false);
  }, []);

  const selectUebung = useCallback((u: Uebungskatalog) => {
    setSelectedUebung(u);
    setQuickStep(2);
  }, []);

  const saveQuickLog = useCallback(async () => {
    if (!selectedUebung) return;
    const gewicht = parseFloat(quickGewicht.replace(',', '.'));
    const reps = parseInt(quickReps, 10);
    if (isNaN(gewicht) || isNaN(reps)) return;
    setQuickSaving(true);
    try {
      const now = format(clock, "yyyy-MM-dd'T'HH:mm");
      await LivingAppsService.createTrainingstagbuchEntry({
        uebung: createRecordUrl(APP_IDS.UEBUNGSKATALOG, selectedUebung.record_id),
        datum_uhrzeit: now,
        gewicht_kg: gewicht,
        wiederholungen: reps,
      });
      fetchAll();
      undoToast(tx`Satz erfasst: ${selectedUebung.fields.name} · ${gewicht} kg × ${reps}`);
      setQuickLogOpen(false);
    } finally {
      setQuickSaving(false);
    }
  }, [selectedUebung, quickGewicht, quickReps, clock, fetchAll]);

  // ── Heatmap data ──
  const heatmapData = useMemo(() => {
    const monthStart = startOfMonth(heatmapMonth);
    const monthEnd = endOfMonth(heatmapMonth);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

    const countByDay = new Map<string, number>();
    for (const r of trainingstagbuch) {
      if (!r.fields.datum_uhrzeit) continue;
      try {
        const d = parseISO(r.fields.datum_uhrzeit);
        const key = format(d, 'yyyy-MM-dd');
        countByDay.set(key, (countByDay.get(key) ?? 0) + 1);
      } catch { /* skip */ }
    }

    const maxCount = Math.max(1, ...Array.from(countByDay.values()));

    // Pad start: Mon=0 … Sun=6
    const firstDow = getDay(monthStart); // 0=Sun
    const padStart = firstDow === 0 ? 6 : firstDow - 1;

    return { days, countByDay, maxCount, padStart };
  }, [heatmapMonth, trainingstagbuch]);

  // ── Strength progress (per exercise: latest vs. first recorded weight) ──
  const strengthProgress = useMemo(() => {
    const byUebung = new Map<string, number[]>();
    for (const r of trainingstagbuch) {
      const uid = extractRecordId(r.fields.uebung);
      if (!uid || !r.fields.gewicht_kg) continue;
      const arr = byUebung.get(uid) ?? [];
      arr.push(r.fields.gewicht_kg);
      byUebung.set(uid, arr);
    }
    const results: Array<{ name: string; first: number; last: number; pct: number }> = [];
    for (const [uid, weights] of byUebung.entries()) {
      if (weights.length < 2) continue;
      const first = weights[0];
      const last = weights[weights.length - 1];
      const pct = Math.round(((last - first) / first) * 100);
      const name = uebungskatalogMap.get(uid)?.fields.name ?? '—';
      results.push({ name, first, last, pct });
    }
    return results.sort((a, b) => b.pct - a.pct).slice(0, 5);
  }, [trainingstagbuch, uebungskatalogMap]);

  // ── Recent sets ──
  const recentSets = useMemo(() => {
    return [...enrichedTrainingstagbuch]
      .sort((a, b) => (b.fields.datum_uhrzeit ?? '').localeCompare(a.fields.datum_uhrzeit ?? ''))
      .slice(0, 8);
  }, [enrichedTrainingstagbuch]);

  // ── KPIs ──
  const todayKey = format(clock, 'yyyy-MM-dd');
  const satzHeuteCount = useMemo(() => {
    return trainingstagbuch.filter(r => {
      if (!r.fields.datum_uhrzeit) return false;
      try { return format(parseISO(r.fields.datum_uhrzeit), 'yyyy-MM-dd') === todayKey; } catch { return false; }
    }).length;
  }, [trainingstagbuch, todayKey]);

  const trainingstageBisher = useMemo(() => {
    const keys = new Set<string>();
    for (const r of trainingstagbuch) {
      if (!r.fields.datum_uhrzeit) continue;
      try { keys.add(format(parseISO(r.fields.datum_uhrzeit), 'yyyy-MM-dd')); } catch { /* skip */ }
    }
    return keys.size;
  }, [trainingstagbuch]);

  // ── Inline delete for training entry ──
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const handleDeleteTraining = useCallback(async (id: string) => {
    const snap = trainingstagbuch.find(r => r.record_id === id);
    await LivingAppsService.deleteTrainingstagbuchEntry(id);
    fetchAll();
    undoToast(tx('Satz gelöscht'), async () => {
      if (!snap) return;
      await LivingAppsService.createTrainingstagbuchEntry(snap.fields as any);
      fetchAll();
    });
    setDeleteTarget(null);
  }, [trainingstagbuch, fetchAll]);

  // ──────────────────────────────────────────────────────────────────────────
  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;
  // ──────────────────────────────────────────────────────────────────────────

  const heatTone = (count: number) => {
    if (count === 0) return 'bg-muted/50';
    const ratio = count / heatmapData.maxCount;
    if (ratio < 0.25) return 'bg-primary/20';
    if (ratio < 0.5) return 'bg-primary/45';
    if (ratio < 0.75) return 'bg-primary/70';
    return 'bg-primary';
  };

  const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const monthLabel = format(heatmapMonth, 'MMMM yyyy', { locale: dateFnsLocale() });

  const bestProgress = strengthProgress[0];
  const grussText = gruss(clock);

  const contextLine = (() => {
    if (trainingstagbuch.length === 0) return tx('Starte dein erstes Training heute!');
    if (satzHeuteCount > 0) return tx`Heute ${satzHeuteCount} ${satzHeuteCount === 1 ? tx('Satz') : tx('Sätze')} erfasst — weiter so!`;
    if (trainingstageBisher > 0) return tx`${trainingstageBisher} Trainingstage bisher — heute wieder?`;
    return tx('Erfasse deinen nächsten Satz.');
  })();

  return (
    <div className="space-y-6 pb-8">
      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{grussText}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{contextLine}</p>
        </div>
        <div className="flex gap-2 flex-wrap shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={() => { setEditingUebung(null); setUebungDialogOpen(true); }}
          >
            <IconDumbbell size={16} className="shrink-0 mr-1" />
            <span className="hidden sm:inline">{tx('Übung anlegen')}</span>
            <span className="sm:hidden">{tx('Übung')}</span>
          </Button>
          <Button
            size="sm"
            onClick={openQuickLog}
          >
            <IconPlus size={16} className="shrink-0 mr-1" />
            <span>{tx('Satz erfassen')}</span>
          </Button>
        </div>
      </div>

      {/* ── KPI Strip ── */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border bg-card p-4 text-center">
          <div className="flex justify-center mb-1">
            <IconFlame size={18} className="text-warning shrink-0" />
          </div>
          <div className="text-2xl font-bold">{satzHeuteCount}</div>
          <div className="text-xs text-muted-foreground mt-0.5 truncate">{tx('Sätze heute')}</div>
        </div>
        <div className="rounded-xl border bg-card p-4 text-center">
          <div className="flex justify-center mb-1">
            <IconTargetArrow size={18} className="text-primary shrink-0" />
          </div>
          <div className="text-2xl font-bold">{trainingstageBisher}</div>
          <div className="text-xs text-muted-foreground mt-0.5 truncate">{tx('Trainingstage')}</div>
        </div>
        <div className="rounded-xl border bg-card p-4 text-center">
          <div className="flex justify-center mb-1">
            <IconTrendingUp size={18} className="text-success shrink-0" />
          </div>
          <div className="text-2xl font-bold truncate">
            {bestProgress ? `+${bestProgress.pct}%` : '—'}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5 truncate">
            {bestProgress ? bestProgress.name : tx('Stärker werden')}
          </div>
        </div>
      </div>

      {/* ── Main area: heatmap + recent ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Heatmap */}
        <div className="lg:col-span-3 rounded-xl border bg-card p-5">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <span className="font-semibold text-foreground capitalize">{monthLabel}</span>
            <div className="flex gap-1">
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => setHeatmapMonth(m => subMonths(m, 1))}
              >
                <IconChevronLeft size={16} />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => setHeatmapMonth(startOfMonth(clock))}
                disabled={isSameDay(heatmapMonth, startOfMonth(clock))}
              >
                <span className="text-xs">{tx('Heute')}</span>
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => setHeatmapMonth(m => addMonths(m, 1))}
              >
                <IconChevronRight size={16} />
              </Button>
            </div>
          </div>

          {/* Weekday labels */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {weekdays.map(d => (
              <div key={d} className="text-center text-xs text-muted-foreground font-medium py-0.5">{d}</div>
            ))}
          </div>

          {/* Calendar cells */}
          <div className="grid grid-cols-7 gap-1">
            {/* padding before first day */}
            {Array.from({ length: heatmapData.padStart }).map((_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {heatmapData.days.map(day => {
              const key = format(day, 'yyyy-MM-dd');
              const count = heatmapData.countByDay.get(key) ?? 0;
              const today = isToday(day);
              return (
                <div
                  key={key}
                  title={count > 0 ? tx`${format(day, 'd. MMM', { locale: dateFnsLocale() })}: ${count} Satz/Sätze` : format(day, 'd. MMM', { locale: dateFnsLocale() })}
                  className={[
                    'aspect-square rounded-md flex items-center justify-center relative cursor-default',
                    heatTone(count),
                    today ? 'ring-2 ring-primary ring-offset-1' : '',
                  ].join(' ')}
                >
                  <span className={[
                    'text-xs select-none',
                    count > 0 && heatmapData.maxCount > 0 && count / heatmapData.maxCount >= 0.5
                      ? 'text-primary-foreground font-semibold'
                      : 'text-muted-foreground',
                  ].join(' ')}>
                    {format(day, 'd')}
                  </span>
                  {count > 0 && (
                    <span className="absolute -top-1 -right-1 text-[9px] bg-primary text-primary-foreground rounded-full w-3.5 h-3.5 flex items-center justify-center font-bold leading-none">
                      {count > 9 ? '9+' : count}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex items-center gap-2 mt-3 justify-end">
            <span className="text-xs text-muted-foreground">{tx('Weniger')}</span>
            {[0, 0.2, 0.5, 0.8, 1].map((r, i) => (
              <div
                key={i}
                className={[
                  'w-3.5 h-3.5 rounded-sm',
                  r === 0 ? 'bg-muted/50' : r < 0.25 ? 'bg-primary/20' : r < 0.5 ? 'bg-primary/45' : r < 0.75 ? 'bg-primary/70' : 'bg-primary',
                ].join(' ')}
              />
            ))}
            <span className="text-xs text-muted-foreground">{tx('Mehr')}</span>
          </div>
        </div>

        {/* Recent Sets */}
        <div className="lg:col-span-2 rounded-xl border bg-card flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b">
            <span className="font-semibold text-foreground">{tx('Letzte Sätze')}</span>
            <Button
              size="sm"
              variant="ghost"
              className="text-xs h-7 px-2"
              onClick={() => { setTrainDialogOpen(true); setEditingTraining(null); setPrefillUebung(undefined); }}
            >
              <IconPlus size={14} className="mr-1 shrink-0" />
              {tx('Neuer Satz')}
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y">
            {recentSets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 gap-3 px-5 text-center">
                <IconBarbell size={36} className="text-muted-foreground" stroke={1.5} />
                <p className="text-sm text-muted-foreground">{tx('Noch kein Training erfasst.')}</p>
                <Button size="sm" onClick={openQuickLog}>
                  <IconPlus size={14} className="mr-1 shrink-0" />
                  {tx('Ersten Satz erfassen')}
                </Button>
              </div>
            ) : (
              recentSets.map(r => (
                <div
                  key={r.record_id}
                  className="flex items-center gap-3 px-5 py-3 hover:bg-muted/40 cursor-pointer transition-colors"
                  onClick={() => overlay.replace({ type: 'training', record: r })}
                >
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <IconDumbbell size={16} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{r.uebungName || '—'}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {r.fields.gewicht_kg != null ? `${r.fields.gewicht_kg} kg` : '—'}
                      {' · '}
                      {r.fields.wiederholungen != null ? tx`${r.fields.wiederholungen} Wdh.` : '—'}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground shrink-0">
                    {r.fields.datum_uhrzeit ? format(parseISO(r.fields.datum_uhrzeit), 'd. MMM', { locale: dateFnsLocale() }) : ''}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Strength Progress ── */}
      {strengthProgress.length > 0 && (
        <div className="rounded-xl border bg-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <IconTrendingUp size={18} className="text-success shrink-0" />
            <span className="font-semibold text-foreground">{tx('Stärkere Übungen')}</span>
            <span className="text-xs text-muted-foreground ml-1">{tx('erstes vs. letztes Gewicht')}</span>
          </div>
          <div className="space-y-3">
            {strengthProgress.map(p => (
              <div key={p.name} className="flex items-center gap-3">
                <div className="w-28 sm:w-40 text-sm font-medium truncate shrink-0">{p.name}</div>
                <div className="flex-1 min-w-0 h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={[
                      'h-full rounded-full transition-all',
                      p.pct > 0 ? 'bg-success' : p.pct < 0 ? 'bg-destructive' : 'bg-muted-foreground',
                    ].join(' ')}
                    style={{ width: `${Math.min(100, Math.abs(p.pct))}%` }}
                  />
                </div>
                <div className={[
                  'text-sm font-semibold shrink-0 w-14 text-right',
                  p.pct > 0 ? 'text-success' : p.pct < 0 ? 'text-destructive' : 'text-muted-foreground',
                ].join(' ')}>
                  {p.pct > 0 ? '+' : ''}{p.pct}%
                </div>
                <div className="text-xs text-muted-foreground shrink-0 hidden sm:block">
                  {p.first} → {p.last} {tx('kg')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Exercise Catalogue ── */}
      {uebungskatalog.length > 0 && (
        <div className="rounded-xl border bg-card overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b">
            <span className="font-semibold text-foreground">{tx('Übungskatalog')}</span>
            <Button
              size="sm"
              variant="ghost"
              className="text-xs h-7 px-2"
              onClick={() => { setEditingUebung(null); setUebungDialogOpen(true); }}
            >
              <IconPlus size={14} className="mr-1 shrink-0" />
              {tx('Neue Übung')}
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 divide-x divide-y">
            {uebungskatalog.slice(0, 10).map(u => {
              const muskel = u.fields.muskelgruppe?.label ?? '—';
              return (
                <div
                  key={u.record_id}
                  className="p-4 cursor-pointer hover:bg-muted/40 transition-colors"
                  onClick={() => overlay.replace({ type: 'uebung', record: u })}
                >
                  <div className="text-sm font-medium truncate">{u.fields.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5 truncate">{muskel}</div>
                  <button
                    className="mt-2 text-xs text-primary font-medium"
                    onClick={e => {
                      e.stopPropagation();
                      setPrefillUebung(u.record_id);
                      setEditingTraining(null);
                      setTrainDialogOpen(true);
                    }}
                  >
                    {tx('+ Satz')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Empty state ── */}
      {trainingstagbuch.length === 0 && uebungskatalog.length === 0 && (
        <div className="rounded-xl border bg-card flex flex-col items-center justify-center py-16 gap-4 text-center px-6">
          <IconBarbell size={48} className="text-muted-foreground" stroke={1.5} />
          <div>
            <div className="font-semibold text-foreground">{tx('Richte deinen Fitnesstracker ein')}</div>
            <div className="text-sm text-muted-foreground mt-1">{tx('Lege zuerst eine Übung an, dann kannst du Sätze erfassen.')}</div>
          </div>
          <Button onClick={() => { setEditingUebung(null); setUebungDialogOpen(true); }}>
            <IconPlus size={16} className="mr-1 shrink-0" />
            {tx('Erste Übung anlegen')}
          </Button>
        </div>
      )}

      {/* ── Quick Log Modal ── */}
      {quickLogOpen && (
        <div
          className="fixed inset-0 z-[var(--z-overlay)] flex items-end sm:items-center justify-center"
          onClick={closeQuickLog}
        >
          <div className="absolute inset-0 bg-black/50" />
          <div
            className="relative bg-card rounded-t-2xl sm:rounded-2xl w-full max-w-sm mx-auto p-6 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            {quickStep === 1 ? (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold text-lg">{tx('Übung wählen')}</h2>
                  <button onClick={closeQuickLog} className="text-muted-foreground hover:text-foreground p-1">
                    <IconX size={20} />
                  </button>
                </div>
                {uebungskatalog.length === 0 ? (
                  <div className="text-center py-6">
                    <p className="text-sm text-muted-foreground mb-3">{tx('Noch keine Übungen angelegt.')}</p>
                    <Button size="sm" onClick={() => { closeQuickLog(); setEditingUebung(null); setUebungDialogOpen(true); }}>
                      {tx('Übung anlegen')}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {uebungskatalog.map(u => (
                      <button
                        key={u.record_id}
                        className="w-full text-left flex items-center gap-3 p-3 rounded-lg hover:bg-muted/60 active:bg-muted transition-colors border border-transparent hover:border-border"
                        onClick={() => selectUebung(u)}
                      >
                        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <IconDumbbell size={16} className="text-primary" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-sm truncate">{u.fields.name}</div>
                          <div className="text-xs text-muted-foreground truncate">{u.fields.muskelgruppe?.label ?? '—'}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 mb-4">
                  <button
                    onClick={() => setQuickStep(1)}
                    className="text-muted-foreground hover:text-foreground p-1"
                  >
                    <IconChevronLeft size={20} />
                  </button>
                  <h2 className="font-semibold text-lg flex-1 truncate">
                    {selectedUebung?.fields.name}
                  </h2>
                  <button onClick={closeQuickLog} className="text-muted-foreground hover:text-foreground p-1">
                    <IconX size={20} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-4 mb-5">
                  <div>
                    <label className="text-sm font-medium text-foreground block mb-1.5">{tx('Gewicht (kg)')}</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      className="w-full border border-input rounded-lg px-3 py-3 text-xl font-bold text-center bg-background focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="80"
                      value={quickGewicht}
                      onChange={e => setQuickGewicht(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-foreground block mb-1.5">{tx('Wiederholungen')}</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      className="w-full border border-input rounded-lg px-3 py-3 text-xl font-bold text-center bg-background focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="12"
                      value={quickReps}
                      onChange={e => setQuickReps(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  className="w-full h-12 text-base font-semibold"
                  disabled={!quickGewicht || !quickReps || quickSaving}
                  onClick={saveQuickLog}
                >
                  {quickSaving ? (
                    <span className="animate-pulse">{tx('Speichern…')}</span>
                  ) : (
                    <>
                      <IconCheck size={18} className="mr-2 shrink-0" />
                      {tx('Satz speichern')}
                    </>
                  )}
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Full Trainingstagbuch Dialog ── */}
      <TrainingstagbuchDialog
        open={trainDialogOpen}
        onClose={() => { setTrainDialogOpen(false); setEditingTraining(null); setPrefillUebung(undefined); }}
        onSubmit={async (fields) => {
          if (editingTraining) {
            await LivingAppsService.updateTrainingstagbuchEntry(editingTraining.record_id, fields);
          } else {
            await LivingAppsService.createTrainingstagbuchEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editingTraining
          ? editingTraining.fields as any
          : prefillUebung
            ? { uebung: prefillUebung, datum_uhrzeit: format(clock, "yyyy-MM-dd'T'HH:mm") }
            : { datum_uhrzeit: format(clock, "yyyy-MM-dd'T'HH:mm") }
        }
        recordId={editingTraining?.record_id}
        uebungskatalogList={uebungskatalog}
        enablePhotoScan={AI_PHOTO_SCAN['Trainingstagbuch']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Trainingstagbuch']}
      />

      {/* ── Uebungskatalog Dialog ── */}
      <UebungskatalogDialog
        open={uebungDialogOpen}
        onClose={() => { setUebungDialogOpen(false); setEditingUebung(null); }}
        onSubmit={async (fields) => {
          if (editingUebung) {
            await LivingAppsService.updateUebungskatalogEntry(editingUebung.record_id, fields);
          } else {
            await LivingAppsService.createUebungskatalogEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editingUebung?.fields as any}
        recordId={editingUebung?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Uebungskatalog']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Uebungskatalog']}
      />

      {/* ── Record Overlay ── */}
      <RecordOverlayHost
        overlay={overlay}
        render={top => {
          if (top.type === 'training') {
            const r = top.record;
            return (
              <>
                <RecordHeader
                  title={enrichedTrainingstagbuch.find(e => e.record_id === r.record_id)?.uebungName ?? '—'}
                  subtitle={r.fields.datum_uhrzeit ? formatDateTime(r.fields.datum_uhrzeit) : undefined}
                />
                <TrainingstagbuchDetails
                  record={r}
                  uebungskatalogList={uebungskatalog}
                  onOpenUebungskatalog={u => overlay.push({ type: 'uebung', record: u })}
                />
              </>
            );
          }
          if (top.type === 'uebung') {
            const u = top.record;
            return (
              <>
                <RecordHeader
                  title={u.fields.name ?? '—'}
                  subtitle={u.fields.muskelgruppe?.label}
                />
                <UebungskatalogDetails
                  record={u}
                  trainingstagbuchList={trainingstagbuch}
                  onOpenTrainingstagbuch={r => overlay.push({ type: 'training', record: r })}
                  onAddTrainingstagbuch={() => {
                    setPrefillUebung(u.record_id);
                    setEditingTraining(null);
                    setTrainDialogOpen(true);
                  }}
                />
              </>
            );
          }
          return null;
        }}
        onEdit={top => {
          if (top.type === 'training') {
            setEditingTraining(top.record);
            setTrainDialogOpen(true);
          } else if (top.type === 'uebung') {
            setEditingUebung(top.record);
            setUebungDialogOpen(true);
          }
        }}
      />
    </div>
  );
}
