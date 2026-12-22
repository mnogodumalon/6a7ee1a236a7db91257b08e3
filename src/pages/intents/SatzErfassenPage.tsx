/**
 * Satz erfassen — 2-Schritt-Wizard für schnelle Trainingserfassung.
 * Steps: 1) Übung wählen (aus Übungskatalog) → 2) Satz-Details eingeben (Gewicht + Wiederholungen + Notiz).
 * Reads: uebungskatalog. Writes: trainingstagbuch (createTrainingstagbuchEntry).
 * Composes: IntentWizardShell, EntitySelectStep.
 * Optimiert für Handy-Einhandnutzung.
 */

import { useState } from 'react';
import { format } from 'date-fns';
import { IconBarbell, IconPlus, IconCheck } from '@tabler/icons-react';
import { IntentWizardShell } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { useDashboardData } from '@/hooks/useDashboardData';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { APP_IDS } from '@/types/app';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Uebungskatalog } from '@/types/app';
import { tx } from '@/i18n';

export default function SatzErfassenPage() {
  const { uebungskatalog, loading, error, fetchAll } = useDashboardData();

  const [step, setStep] = useState(1);

  // Step 1 state
  const [selectedUebung, setSelectedUebung] = useState<Uebungskatalog | null>(null);
  const [showCreateUebung, setShowCreateUebung] = useState(false);
  const [newUebungName, setNewUebungName] = useState('');
  const [isCreatingUebung, setIsCreatingUebung] = useState(false);

  // Step 2 state
  const [gewichtKg, setGewichtKg] = useState('');
  const [wiederholungen, setWiederholungen] = useState('');
  const [satzNotiz, setSatzNotiz] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Success state
  const [successRecord, setSuccessRecord] = useState<{
    uebungName: string;
    gewicht: number;
    reps: number;
    savedUebungId: string;
  } | null>(null);

  const handleSelectUebung = (id: string) => {
    const found = uebungskatalog.find(u => u.record_id === id) ?? null;
    setSelectedUebung(found);
    setStep(2);
  };

  const handleCreateUebung = async () => {
    if (!newUebungName.trim()) return;
    setIsCreatingUebung(true);
    try {
      const created = await LivingAppsService.createUebungskatalogEntry({ name: newUebungName.trim() });
      await fetchAll();
      setShowCreateUebung(false);
      setNewUebungName('');
      // auto-select the newly created exercise
      setSelectedUebung({ record_id: created.record_id, created_at: '', updated_at: null, createdat: '', updatedat: null, fields: { name: newUebungName.trim() } });
      setStep(2);
    } finally {
      setIsCreatingUebung(false);
    }
  };

  const handleSaveSatz = async () => {
    if (!selectedUebung || !gewichtKg || !wiederholungen) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await LivingAppsService.createTrainingstagbuchEntry({
        uebung: createRecordUrl(APP_IDS.UEBUNGSKATALOG, selectedUebung.record_id),
        datum_uhrzeit: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        gewicht_kg: Number(gewichtKg),
        wiederholungen: Number(wiederholungen),
        satz_notiz: satzNotiz.trim() || undefined,
      });
      setSuccessRecord({
        uebungName: selectedUebung.fields.name ?? '',
        gewicht: Number(gewichtKg),
        reps: Number(wiederholungen),
        savedUebungId: selectedUebung.record_id,
      });
      fetchAll();
    } catch {
      setSaveError(tx('Speichern fehlgeschlagen. Bitte erneut versuchen.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleWeiterenSatz = () => {
    // Keep same exercise, go back to step 2 with cleared inputs
    setGewichtKg('');
    setWiederholungen('');
    setSatzNotiz('');
    setSaveError(null);
    setSuccessRecord(null);
    // selectedUebung stays set — jump directly to step 2
    setStep(2);
  };

  const handleNeueUebung = () => {
    setSelectedUebung(null);
    setGewichtKg('');
    setWiederholungen('');
    setSatzNotiz('');
    setSaveError(null);
    setSuccessRecord(null);
    setStep(1);
  };

  const canSave = !!selectedUebung && !!gewichtKg && !!wiederholungen && Number(gewichtKg) > 0 && Number(wiederholungen) > 0;

  return (
    <IntentWizardShell
      title={tx('Satz erfassen')}
      subtitle={tx('Übung wählen und Satz eintragen')}
      steps={[{ label: tx('Übung') }, { label: tx('Satz') }]}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* Step 1 — Übung wählen */}
      {step === 1 && (
        <EntitySelectStep
          items={uebungskatalog.map(u => ({
            id: u.record_id,
            title: u.fields.name ?? tx('(Ohne Name)'),
            subtitle: u.fields.muskelgruppe?.label,
            icon: <IconBarbell size={20} className="text-primary" />,
          }))}
          onSelect={handleSelectUebung}
          searchPlaceholder={tx('Übung suchen …')}
          createLabel={tx('Neue Übung anlegen')}
          onCreateNew={() => setShowCreateUebung(true)}
          emptyText={tx('Noch keine Übungen. Lege jetzt deine erste Übung an.')}
          createDialog={showCreateUebung && (
            <div className="rounded-2xl border bg-card p-4 space-y-3">
              <p className="text-sm font-medium text-foreground">{tx('Neue Übung')}</p>
              <Input
                value={newUebungName}
                onChange={e => setNewUebungName(e.target.value)}
                placeholder={tx('Name der Übung')}
                autoFocus
                onKeyDown={e => { if (e.key === 'Enter') handleCreateUebung(); }}
              />
              <p className="text-xs text-muted-foreground">
                {tx('Muskelgruppe und Notizen kannst du später im Übungskatalog ergänzen.')}
              </p>
              <div className="flex gap-2">
                <Button
                  className="flex-1"
                  disabled={!newUebungName.trim() || isCreatingUebung}
                  onClick={handleCreateUebung}
                >
                  <IconPlus size={16} className="shrink-0 mr-1" />
                  {isCreatingUebung ? tx('Anlegen …') : tx('Anlegen')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => { setShowCreateUebung(false); setNewUebungName(''); }}
                >
                  {tx('Abbrechen')}
                </Button>
              </div>
            </div>
          )}
        />
      )}

      {/* Step 2 — Satz-Details eingeben */}
      {step === 2 && (
        successRecord ? (
          /* Success screen */
          <div className="flex flex-col items-center text-center gap-6 py-10 px-4">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              <IconCheck size={32} className="text-primary" />
            </div>
            <div className="space-y-1">
              <p className="text-lg font-semibold text-foreground">{successRecord.uebungName}</p>
              <p className="text-3xl font-bold text-primary">
                {successRecord.gewicht} {tx('kg ×')} {successRecord.reps}
              </p>
              <p className="text-sm text-muted-foreground">{tx('Satz gespeichert')}</p>
            </div>
            <div className="flex flex-col gap-3 w-full max-w-xs">
              <Button className="w-full" onClick={handleWeiterenSatz}>
                {tx('Weiteren Satz')}
              </Button>
              <Button variant="outline" className="w-full" onClick={handleNeueUebung}>
                {tx('Neue Übung')}
              </Button>
            </div>
          </div>
        ) : (
          /* Input form */
          selectedUebung ? (
            <div className="space-y-6 px-1">
              {/* Selected exercise context */}
              <div className="rounded-2xl border bg-secondary/50 px-4 py-3 flex items-center gap-3">
                <IconBarbell size={20} className="text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-foreground truncate">{selectedUebung.fields.name}</p>
                  {selectedUebung.fields.muskelgruppe?.label && (
                    <p className="text-xs text-muted-foreground">{selectedUebung.fields.muskelgruppe.label}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto shrink-0 text-muted-foreground"
                  onClick={() => setStep(1)}
                >
                  {tx('Ändern')}
                </Button>
              </div>

              {/* Gewicht */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="gewicht">
                  {tx('Gewicht (kg)')}
                </label>
                <Input
                  id="gewicht"
                  type="number"
                  inputMode="decimal"
                  value={gewichtKg}
                  onChange={e => setGewichtKg(e.target.value)}
                  placeholder="z. B. 80"
                  className="text-2xl font-bold h-14 text-center"
                  min="0"
                  step="0.5"
                />
              </div>

              {/* Wiederholungen */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="wiederholungen">
                  {tx('Wiederholungen')}
                </label>
                <Input
                  id="wiederholungen"
                  type="number"
                  inputMode="numeric"
                  value={wiederholungen}
                  onChange={e => setWiederholungen(e.target.value)}
                  placeholder="z. B. 10"
                  className="text-2xl font-bold h-14 text-center"
                  min="1"
                  step="1"
                />
              </div>

              {/* Notiz (optional) */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground" htmlFor="satz-notiz">
                  {tx('Notiz')} <span className="text-muted-foreground font-normal">{tx('(optional)')}</span>
                </label>
                <Input
                  id="satz-notiz"
                  value={satzNotiz}
                  onChange={e => setSatzNotiz(e.target.value)}
                  placeholder={tx('z. B. Tempo langsam, Pause 90 s')}
                />
              </div>

              {saveError && (
                <p className="text-sm text-destructive">{saveError}</p>
              )}

              <Button
                className="w-full h-12 text-base"
                disabled={!canSave || isSaving}
                onClick={handleSaveSatz}
              >
                {isSaving ? tx('Speichern …') : tx('Satz speichern')}
              </Button>
            </div>
          ) : (
            /* Cold-load fallback: step=2 but no exercise selected */
            <div className="text-center py-12 space-y-3">
              <p className="text-sm text-muted-foreground">
                {tx('Bitte zuerst eine Übung auswählen.')}
              </p>
              <Button variant="outline" onClick={() => setStep(1)}>
                {tx('Zurück zur Übungsauswahl')}
              </Button>
            </div>
          )
        )
      )}
    </IntentWizardShell>
  );
}
