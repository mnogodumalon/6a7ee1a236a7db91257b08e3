/**
 * Satz erfassen — 2-Schritt-Wizard für mobiles Trainingslogging.
 * Steps: 1) Übung wählen (aus Uebungskatalog) → 2) Satz eintragen (Gewicht, Wiederholungen, Datum/Uhrzeit, Notiz).
 * Reads: uebungskatalog. Writes: trainingstagbuch (createTrainingstagbuchEntry).
 * Composes: IntentWizardShell, EntitySelectStep.
 */

import { useState } from 'react';
import { format } from 'date-fns';
import { IconBarbell, IconCheck, IconPlus } from '@tabler/icons-react';
import { IntentWizardShell } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDashboardData } from '@/hooks/useDashboardData';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { APP_IDS } from '@/types/app';

const WIZARD_STEPS = [{ label: 'Übung wählen' }, { label: 'Satz eintragen' }];

export default function SatzErfassenPage() {
  const { uebungskatalog, loading, error, fetchAll } = useDashboardData();

  const [step, setStep] = useState(1);
  const [selectedUebungId, setSelectedUebungId] = useState<string | null>(null);

  // Step 1 — create new Übung mini-form state
  const [showCreateUebung, setShowCreateUebung] = useState(false);
  const [newUebungName, setNewUebungName] = useState('');
  const [creatingUebung, setCreatingUebung] = useState(false);

  // Step 2 — Satz fields
  const [gewichtStr, setGewichtStr] = useState('');
  const [wiederholungenStr, setWiederholungenStr] = useState('');
  const [datumUhrzeit, setDatumUhrzeit] = useState(
    () => format(new Date(), "yyyy-MM-dd'T'HH:mm")
  );
  const [satzNotiz, setSatzNotiz] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successCount, setSuccessCount] = useState(0);

  const selectedUebung = selectedUebungId
    ? uebungskatalog.find(u => u.record_id === selectedUebungId) ?? null
    : null;

  const handleUebungSelect = (id: string) => {
    setSelectedUebungId(id);
    setStep(2);
  };

  const handleCreateUebung = async () => {
    if (!newUebungName.trim()) return;
    setCreatingUebung(true);
    try {
      const created = await LivingAppsService.createUebungskatalogEntry({ name: newUebungName.trim() });
      await fetchAll();
      setShowCreateUebung(false);
      setNewUebungName('');
      setSelectedUebungId(created.record_id);
      setStep(2);
    } finally {
      setCreatingUebung(false);
    }
  };

  const resetWizard = () => {
    setStep(1);
    setSelectedUebungId(null);
    setShowCreateUebung(false);
    setNewUebungName('');
    setGewichtStr('');
    setWiederholungenStr('');
    setDatumUhrzeit(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setSatzNotiz('');
    setSubmitError(null);
  };

  const handleSatzSubmit = async () => {
    if (!selectedUebungId) return;
    const gewicht = parseFloat(gewichtStr);
    const wiederholungen = parseInt(wiederholungenStr, 10);
    if (isNaN(gewicht) || isNaN(wiederholungen) || !datumUhrzeit) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      await LivingAppsService.createTrainingstagbuchEntry({
        uebung: createRecordUrl(APP_IDS.UEBUNGSKATALOG, selectedUebungId),
        gewicht_kg: gewicht,
        wiederholungen,
        datum_uhrzeit: datumUhrzeit,
        satz_notiz: satzNotiz.trim() || undefined,
      });
      setSuccessCount(c => c + 1);
      // Reset step 2 fields for the next set, keep the same Übung selected
      setGewichtStr('');
      setWiederholungenStr('');
      setDatumUhrzeit(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
      setSatzNotiz('');
      await fetchAll();
    } catch {
      setSubmitError('Satz konnte nicht gespeichert werden. Bitte erneut versuchen.');
    } finally {
      setSubmitting(false);
    }
  };

  const gewichtValid = gewichtStr !== '' && !isNaN(parseFloat(gewichtStr)) && parseFloat(gewichtStr) > 0;
  const wiederholungenValid = wiederholungenStr !== '' && !isNaN(parseInt(wiederholungenStr, 10)) && parseInt(wiederholungenStr, 10) > 0;
  const canSubmit = selectedUebungId && gewichtValid && wiederholungenValid && !!datumUhrzeit;

  return (
    <IntentWizardShell
      title="Satz erfassen"
      subtitle="Übung wählen und Satz direkt eintragen"
      steps={WIZARD_STEPS}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* ── Schritt 1: Übung wählen ── */}
      {step === 1 && (
        <EntitySelectStep
          items={uebungskatalog.map(u => ({
            id: u.record_id,
            title: u.fields.name ?? '(Ohne Name)',
            subtitle: u.fields.muskelgruppe?.label,
            icon: <IconBarbell size={20} className="text-primary" />,
          }))}
          onSelect={handleUebungSelect}
          searchPlaceholder="Übung suchen …"
          createLabel="Neue Übung anlegen"
          onCreateNew={() => setShowCreateUebung(true)}
          emptyText="Noch keine Übungen im Katalog"
          createDialog={showCreateUebung && (
            <div className="rounded-2xl border bg-card p-4 space-y-3">
              <p className="text-sm font-medium">Neue Übung anlegen</p>
              <Input
                value={newUebungName}
                onChange={e => setNewUebungName(e.target.value)}
                placeholder="Name der Übung"
                autoFocus
              />
              <div className="flex gap-2">
                <Button
                  disabled={!newUebungName.trim() || creatingUebung}
                  onClick={handleCreateUebung}
                  className="flex-1"
                >
                  <IconPlus size={16} className="shrink-0 mr-1" />
                  {creatingUebung ? 'Wird angelegt …' : 'Anlegen & wählen'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => { setShowCreateUebung(false); setNewUebungName(''); }}
                >
                  Abbrechen
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Muskelgruppe und Notizen kannst du später im Übungskatalog ergänzen.
              </p>
            </div>
          )}
        />
      )}

      {/* ── Schritt 2: Satz eintragen ── */}
      {step === 2 && (
        <div className="space-y-6 pb-8">
          {/* Missing prerequisite fallback */}
          {!selectedUebungId ? (
            <div className="text-center py-12 space-y-3">
              <p className="text-sm text-muted-foreground">
                Dieser Schritt braucht eine gewählte Übung aus Schritt 1.
              </p>
              <Button variant="outline" onClick={() => setStep(1)}>
                Zurück zu Schritt 1
              </Button>
            </div>
          ) : (
            <>
              {/* Gewählte Übung anzeigen */}
              <div className="rounded-2xl border bg-secondary/40 px-4 py-3 flex items-center gap-3">
                <IconBarbell size={22} className="text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-foreground truncate">
                    {selectedUebung?.fields.name ?? '—'}
                  </p>
                  {selectedUebung?.fields.muskelgruppe?.label && (
                    <p className="text-xs text-muted-foreground">
                      {selectedUebung.fields.muskelgruppe.label}
                    </p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto shrink-0 text-muted-foreground"
                  onClick={() => setStep(1)}
                >
                  Ändern
                </Button>
              </div>

              {/* Erfolgs-Feedback */}
              {successCount > 0 && (
                <div className="rounded-2xl border border-green-200 bg-green-50 dark:bg-green-950/30 dark:border-green-900 px-4 py-3 flex items-center gap-2">
                  <IconCheck size={18} className="text-green-600 shrink-0" />
                  <p className="text-sm text-green-700 dark:text-green-400">
                    {successCount === 1
                      ? '1 Satz gespeichert — trag den nächsten ein!'
                      : `${successCount} Sätze gespeichert!`}
                  </p>
                </div>
              )}

              {/* Zahlenfelder — große Touch-Targets */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="gewicht">
                    Gewicht (kg) <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="gewicht"
                    type="number"
                    inputMode="numeric"
                    value={gewichtStr}
                    onChange={e => setGewichtStr(e.target.value)}
                    placeholder="z. B. 80"
                    className="text-2xl font-bold h-16 text-center"
                    min="0"
                    step="0.5"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="wiederholungen">
                    Wiederholungen <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="wiederholungen"
                    type="number"
                    inputMode="numeric"
                    value={wiederholungenStr}
                    onChange={e => setWiederholungenStr(e.target.value)}
                    placeholder="z. B. 10"
                    className="text-2xl font-bold h-16 text-center"
                    min="1"
                    step="1"
                  />
                </div>
              </div>

              {/* Datum & Uhrzeit */}
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="datum_uhrzeit">
                  Datum & Uhrzeit <span className="text-destructive">*</span>
                </label>
                <Input
                  id="datum_uhrzeit"
                  type="datetime-local"
                  value={datumUhrzeit}
                  onChange={e => setDatumUhrzeit(e.target.value)}
                  className="h-12"
                />
              </div>

              {/* Optionale Notiz */}
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="satz_notiz">
                  Notiz <span className="text-muted-foreground text-xs">(optional)</span>
                </label>
                <Input
                  id="satz_notiz"
                  value={satzNotiz}
                  onChange={e => setSatzNotiz(e.target.value)}
                  placeholder="z. B. Technik war gut, leicht ermüdet"
                />
              </div>

              {/* Fehler */}
              {submitError && (
                <p className="text-sm text-destructive">{submitError}</p>
              )}

              {/* Aktionen */}
              <div className="space-y-3 pt-2">
                <Button
                  className="w-full h-14 text-base font-semibold"
                  disabled={!canSubmit || submitting}
                  onClick={handleSatzSubmit}
                >
                  {submitting ? 'Wird gespeichert …' : 'Satz speichern'}
                </Button>

                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={resetWizard}
                  >
                    Andere Übung wählen
                  </Button>
                  <a href="#/" className="flex-1">
                    <Button variant="ghost" className="w-full">
                      Zum Dashboard
                    </Button>
                  </a>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </IntentWizardShell>
  );
}
