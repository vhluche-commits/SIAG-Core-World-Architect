import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileDiff,
  Lock,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import {
  computeBalanceDelta,
  generateBalanceDeltaMarkdown,
  validateMovesetAndAccessories,
} from '../core/slaBalance';
import {
  downloadTextFile,
  generateAccessoriesBalanceJson,
  generateMovesetBalanceJson,
} from '../core/slaExporters';
import { DRILL_TAG_LABELS } from '../core/slaSeed';
import type {
  AccessoryItem,
  AccessoryModifierType,
  AccessoryTargetStat,
  FighterSlot,
  MoveEntry,
  TrainingComboDrillTag,
} from '../core/slaTypes';
import type { SlaPreviewTab } from './ArtifactPreviewDrawer';

interface MovesetBalancerProps {
  fighters: FighterSlot[];
  baselineFighters: FighterSlot[];
  accessories: AccessoryItem[];
  baselineAccessories: AccessoryItem[];
  onChangeFighters: (next: FighterSlot[]) => void;
  onChangeAccessories: (next: AccessoryItem[]) => void;
  onOpenPreview: (tab: SlaPreviewTab) => void;
}

type BalancerSubTab = 'roster' | 'accessories' | 'validator';

const DRILL_TAGS: TrainingComboDrillTag[] = [
  'base',
  'guard_break',
  'special_sp',
  'jankie_link',
  'substitution_l1',
  'grab_proximity',
];

const TARGET_STAT_LABELS: Record<AccessoryTargetStat, string> = {
  attackDamage: 'Danno Attacco',
  guardDamage: 'Danno Guardia',
  spGain: 'Guadagno SP',
  jpGain: 'Guadagno JP',
  chipDamage: 'Chip Damage',
  moveSpeed: 'Velocità Movimento',
  defenseReduction: 'Mitigazione Danno',
};

export function MovesetBalancer({
  fighters,
  baselineFighters,
  accessories,
  baselineAccessories,
  onChangeFighters,
  onChangeAccessories,
  onOpenPreview,
}: MovesetBalancerProps) {
  const [subTab, setSubTab] = useState<BalancerSubTab>('roster');
  const [selectedSlot, setSelectedSlot] = useState<number>(1);
  const [drillFilter, setDrillFilter] = useState<TrainingComboDrillTag | 'all'>('all');
  const [accCategoryFilter, setAccCategoryFilter] = useState<string>('all');

  const activeFighter =
    fighters.find((f) => f.slotNumber === selectedSlot) ?? fighters[0];

  const issues = useMemo(
    () => validateMovesetAndAccessories(fighters, accessories),
    [fighters, accessories]
  );

  const deltaReport = useMemo(
    () =>
      computeBalanceDelta(
        baselineFighters,
        fighters,
        baselineAccessories,
        accessories
      ),
    [baselineFighters, fighters, baselineAccessories, accessories]
  );

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const activeFightersCount = fighters.filter((f) => f.status === 'active').length;
  const draftFightersCount = fighters.filter((f) => f.status === 'classified_draft').length;

  const updateFighter = (slotNumber: number, updater: (f: FighterSlot) => FighterSlot) => {
    onChangeFighters(
      fighters.map((f) => (f.slotNumber === slotNumber ? updater(f) : f))
    );
  };

  const updateMove = (moveId: string, patch: Partial<MoveEntry>) => {
    updateFighter(activeFighter.slotNumber, (f) => ({
      ...f,
      moves: f.moves.map((m) => (m.id === moveId ? { ...m, ...patch } : m)),
    }));
  };

  const toggleClassifiedSlot = (fighter: FighterSlot) => {
    if (fighter.status === 'active') return;
    const nextStatus =
      fighter.status === 'classified_locked' ? 'classified_draft' : 'classified_locked';
    updateFighter(fighter.slotNumber, (f) => ({
      ...f,
      status: nextStatus,
      codename:
        nextStatus === 'classified_draft' && f.codename.startsWith('CLASSIFIED')
          ? `Prototipo Bunker ${String(f.slotNumber).padStart(2, '0')}`
          : f.codename,
    }));
  };

  const updateAccessory = (id: string, patch: Partial<AccessoryItem>) => {
    onChangeAccessories(
      accessories.map((a) => (a.id === id ? { ...a, ...patch } : a))
    );
  };

  const filteredMoves = activeFighter.moves.filter(
    (m) => drillFilter === 'all' || m.drillTag === drillFilter
  );

  const filteredAccessories = accessories.filter(
    (a) => accCategoryFilter === 'all' || a.category === accCategoryFilter
  );

  const issuesByMoveId = useMemo(() => {
    const map = new Map<string, number>();
    for (const iss of issues) {
      if (iss.scope === 'move') {
        for (const m of activeFighter.moves) {
          if (iss.id.endsWith(m.id)) {
            map.set(m.id, (map.get(m.id) ?? 0) + 1);
          }
        }
      }
    }
    return map;
  }, [issues, activeFighter.moves]);

  return (
    <div className="space-y-6">
      {/* Sub-navigation & Module Summary Strip */}
      <section className="glass-panel rounded-lg p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-md bg-slate-900/80 p-1 border border-slate-800"
            role="tablist"
            aria-label="Sezioni Moveset e Accessori"
          >
            {[
              { id: 'roster' as const, label: `Bunker 16 Slot (${activeFightersCount} Attivi)` },
              { id: 'accessories' as const, label: `21 Accessori` },
              {
                id: 'validator' as const,
                label: `Validatore & Delta (${issues.length})`,
              },
            ].map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono tabular-nums text-slate-400">
            <span>Base HP 1000</span>
            <span aria-hidden="true">·</span>
            <span>{(activeFightersCount + draftFightersCount) * 15} mosse attive/bozza</span>
            <span aria-hidden="true">·</span>
            <span data-testid="balance-delta-count">Delta {deltaReport.totalChanges}</span>
            <span aria-hidden="true">·</span>
            <span
              data-testid="balance-issue-summary"
              className={
                errorCount > 0
                  ? 'text-red-400 font-semibold'
                  : warningCount > 0
                    ? 'text-amber-400 font-semibold'
                    : 'text-emerald-400 font-semibold'
              }
            >
              {issues.length === 0
                ? 'Validatore OK'
                : `${errorCount} errori / ${warningCount} avvisi`}
            </span>
          </div>
        </div>
      </section>

      {/* TAB 1: 16-SLOT TOP SECRET BUNKER FILE & 15-MOVE FRAME DATA SHEET */}
      {subTab === 'roster' && (
        <div className="space-y-6">
          {/* 16 Slot Fighter Grid */}
          <section className="glass-panel rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Top Secret Bunker File — Griglia 16 Slot Fighter
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  7 fighter Alpha 0.6 attivi (105 mosse) + 9 slot CLASSIFIED bloccabili o preparabili in bozza da 15 mosse.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenPreview('BALANCE_DELTA.md')}
                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900/70 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <FileDiff className="h-3.5 w-3.5" />
                  BALANCE_DELTA.md
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      'moveset_balance.json',
                      generateMovesetBalanceJson(fighters),
                      'application/json'
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900/70 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  moveset_balance.json
                </button>
              </div>
            </div>

            <div
              data-testid="bunker-16-grid"
              className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8"
            >
              {fighters.map((f) => {
                const isSelected = f.slotNumber === activeFighter.slotNumber;
                const isLocked = f.status === 'classified_locked';
                const isDraft = f.status === 'classified_draft';
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedSlot(f.slotNumber)}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-start rounded-md border p-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-amber-500 bg-amber-500/12 text-white'
                        : isLocked
                          ? 'border-slate-800 bg-slate-950/60 text-slate-500 hover:border-slate-700 hover:text-slate-300'
                          : 'border-slate-800 bg-slate-900/60 text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between font-mono text-[11px] tabular-nums">
                      <span className={isSelected ? 'text-amber-400 font-semibold' : 'text-slate-500'}>
                        #{String(f.slotNumber).padStart(2, '0')}
                      </span>
                      {isLocked ? (
                        <Lock className="h-3 w-3 text-slate-500" aria-hidden="true" />
                      ) : isDraft ? (
                        <Unlock className="h-3 w-3 text-sky-400" aria-hidden="true" />
                      ) : (
                        <span className="text-[10px] text-emerald-400">15m</span>
                      )}
                    </div>
                    <span className="mt-1.5 block w-full truncate text-xs font-semibold">
                      {isLocked ? 'CLASSIFIED' : f.codename}
                    </span>
                    <span className="mt-0.5 block w-full truncate font-mono text-[10px] text-slate-400">
                      {isLocked ? 'Slot Futuro' : isDraft ? 'Bozza 15m' : f.archetype}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Fighter Detail & 15-Move Frame Data Sheet */}
          <section className="glass-panel rounded-lg p-5">
            <div className="flex flex-col gap-4 border-b border-slate-800 pb-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-amber-400 tabular-nums">
                    SLOT #{String(activeFighter.slotNumber).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">/</span>
                  <h2 className="text-base font-semibold text-white">
                    {activeFighter.codename}
                  </h2>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono text-xs text-slate-400">
                    {activeFighter.status === 'active'
                      ? 'Alpha 0.6 Attivo'
                      : activeFighter.status === 'classified_draft'
                        ? 'CLASSIFIED Preparabile (Bozza)'
                        : 'CLASSIFIED Bloccato'}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                  HP Base: 1000 (Fisso Core) · SP Max: 100 · JP Max: 100 (Jankie Link = 100) · 60 FPS
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {activeFighter.status === 'classified_draft' && (
                  <button
                    type="button"
                    onClick={() => toggleClassifiedSlot(activeFighter)}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Blocca come CLASSIFIED
                  </button>
                )}

                {activeFighter.status !== 'classified_locked' && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="fighter-walk" className="text-xs text-slate-400">
                      Walk (m/s)
                    </label>
                    <input
                      id="fighter-walk"
                      type="number"
                      step={0.1}
                      value={activeFighter.walkSpeedMps}
                      onChange={(e) =>
                        updateFighter(activeFighter.slotNumber, (f) => ({
                          ...f,
                          walkSpeedMps: Number(e.target.value) || 0,
                        }))
                      }
                      className="h-8 w-16 rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono text-xs tabular-nums text-slate-100"
                    />
                    <label htmlFor="fighter-dash" className="text-xs text-slate-400">
                      Dash (m/s)
                    </label>
                    <input
                      id="fighter-dash"
                      type="number"
                      step={0.1}
                      value={activeFighter.dashSpeedMps}
                      onChange={(e) =>
                        updateFighter(activeFighter.slotNumber, (f) => ({
                          ...f,
                          dashSpeedMps: Number(e.target.value) || 0,
                        }))
                      }
                      className="h-8 w-16 rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono text-xs tabular-nums text-slate-100"
                    />
                  </div>
                )}
              </div>
            </div>

            {activeFighter.status === 'classified_locked' ? (
              <div className="py-12 text-center">
                <Lock className="mx-auto h-7 w-7 text-slate-500" />
                <h3 className="mt-3 text-sm font-semibold text-slate-200">
                  Slot #{String(activeFighter.slotNumber).padStart(2, '0')} — CLASSIFIED (Top Secret Bunker File)
                </h3>
                <p className="mx-auto mt-1.5 max-w-lg text-xs text-slate-400">
                  Questo slot è riservato ai 9 combattenti futuri del roster da 16. Rimane escluso dall&apos;esportazione moveset finché non lo sblocchi per preparare una scheda da 15 mosse.
                </p>
                <button
                  type="button"
                  onClick={() => toggleClassifiedSlot(activeFighter)}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-md bg-amber-500 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Prepara Bozza 15 Mosse
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {/* Editable Codename for Draft + Drill Filter */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeFighter.status === 'classified_draft' && (
                      <div className="flex items-center gap-2">
                        <label htmlFor="draft-codename" className="text-xs text-slate-400">
                          Nome Bozza
                        </label>
                        <input
                          id="draft-codename"
                          type="text"
                          value={activeFighter.codename}
                          onChange={(e) =>
                            updateFighter(activeFighter.slotNumber, (f) => ({
                              ...f,
                              codename: e.target.value,
                            }))
                          }
                          className="h-8 w-44 rounded border border-slate-700 bg-slate-950 px-2.5 text-xs text-white"
                        />
                      </div>
                    )}

                    <label htmlFor="drill-tag-filter" className="text-xs text-slate-400">
                      Filtro TrainingComboDrill:
                    </label>
                    <select
                      id="drill-tag-filter"
                      value={drillFilter}
                      onChange={(e) =>
                        setDrillFilter(e.target.value as TrainingComboDrillTag | 'all')
                      }
                      className="h-8 rounded border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-200"
                    >
                      <option value="all">Tutte le 15 Mosse</option>
                      {DRILL_TAGS.map((tag) => (
                        <option key={tag} value={tag}>
                          {DRILL_TAG_LABELS[tag]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    Visualizzate {filteredMoves.length} / 15 mosse
                  </span>
                </div>

                {/* High-Density 60 FPS Frame Data Table */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[940px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                        <th className="py-2 pr-1.5">#</th>
                        <th className="py-2 px-1.5">Mossa / Input</th>
                        <th className="py-2 px-1.5">TrainingComboDrill</th>
                        <th className="py-2 px-1 text-right">SP C/G</th>
                        <th className="py-2 px-1 text-right">JP C/G</th>
                        <th className="py-2 px-1 text-right">DMG</th>
                        <th className="py-2 px-1 text-right">Chip</th>
                        <th className="py-2 px-1 text-right">Guard</th>
                        <th className="py-2 px-1 text-right">Start</th>
                        <th className="py-2 px-1 text-right">Act</th>
                        <th className="py-2 px-1 text-right">Rec</th>
                        <th className="py-2 px-1 text-right">OnHit</th>
                        <th className="py-2 pl-1 text-right">OnBlk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {filteredMoves.map((move) => {
                        const hasIssue = (issuesByMoveId.get(move.id) ?? 0) > 0;
                        return (
                          <tr
                            key={move.id}
                            className={
                              hasIssue
                                ? 'bg-red-950/30 hover:bg-red-950/45'
                                : 'hover:bg-slate-900/60'
                            }
                          >
                            <td className="py-2 pr-1.5 font-mono text-slate-500 tabular-nums">
                              {String(move.slotIndex).padStart(2, '0')}
                              {hasIssue && (
                                <AlertTriangle
                                  className="ml-1 inline h-3.5 w-3.5 text-red-400"
                                  aria-label="Anomalia rilevata"
                                />
                              )}
                            </td>
                            <td className="py-2 px-1.5">
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  aria-label={`Nome mossa ${move.slotIndex}`}
                                  value={move.name}
                                  onChange={(e) => updateMove(move.id, { name: e.target.value })}
                                  className="h-7 w-36 rounded border border-slate-700/80 bg-slate-950/90 px-2 text-xs font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
                                />
                                <input
                                  type="text"
                                  aria-label={`Input mossa ${move.slotIndex}`}
                                  value={move.inputNotation}
                                  onChange={(e) =>
                                    updateMove(move.id, { inputNotation: e.target.value })
                                  }
                                  className="h-7 w-20 rounded border border-slate-800 bg-slate-950/60 px-1.5 font-mono text-[11px] text-amber-300 focus:border-amber-500 focus:outline-none"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-1.5">
                              <select
                                aria-label={`Tag TrainingComboDrill mossa ${move.slotIndex}`}
                                value={move.drillTag}
                                onChange={(e) =>
                                  updateMove(move.id, {
                                    drillTag: e.target.value as TrainingComboDrillTag,
                                  })
                                }
                                className="h-7 w-32 rounded border border-slate-700/80 bg-slate-950 px-1.5 font-mono text-[11px] text-slate-200 focus:border-amber-500 focus:outline-none"
                              >
                                {DRILL_TAGS.map((tag) => (
                                  <option key={tag} value={tag}>
                                    {tag}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <FrameNumInput
                                  label={`SP Cost mossa ${move.slotIndex}`}
                                  value={move.spCost}
                                  onChange={(v) => updateMove(move.id, { spCost: v })}
                                />
                                <FrameNumInput
                                  label={`SP Gain mossa ${move.slotIndex}`}
                                  value={move.spGain}
                                  onChange={(v) => updateMove(move.id, { spGain: v })}
                                />
                              </div>
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <FrameNumInput
                                  label={`JP Cost mossa ${move.slotIndex}`}
                                  value={move.jpCost}
                                  onChange={(v) => updateMove(move.id, { jpCost: v })}
                                />
                                <FrameNumInput
                                  label={`JP Gain mossa ${move.slotIndex}`}
                                  value={move.jpGain}
                                  onChange={(v) => updateMove(move.id, { jpGain: v })}
                                />
                              </div>
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <FrameNumInput
                                label={`Danno base mossa ${move.slotIndex}`}
                                value={move.baseDamage}
                                onChange={(v) => updateMove(move.id, { baseDamage: v })}
                                wide
                              />
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <FrameNumInput
                                label={`Chip damage mossa ${move.slotIndex}`}
                                value={move.chipDamage}
                                onChange={(v) => updateMove(move.id, { chipDamage: v })}
                              />
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <FrameNumInput
                                label={`Danno guardia mossa ${move.slotIndex}`}
                                value={move.guardDamage}
                                onChange={(v) => updateMove(move.id, { guardDamage: v })}
                              />
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <FrameNumInput
                                label={`Startup frame mossa ${move.slotIndex}`}
                                value={move.startupFrames}
                                onChange={(v) => updateMove(move.id, { startupFrames: v })}
                              />
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <FrameNumInput
                                label={`Active frame mossa ${move.slotIndex}`}
                                value={move.activeFrames}
                                onChange={(v) => updateMove(move.id, { activeFrames: v })}
                              />
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <FrameNumInput
                                label={`Recovery frame mossa ${move.slotIndex}`}
                                value={move.recoveryFrames}
                                onChange={(v) => updateMove(move.id, { recoveryFrames: v })}
                              />
                            </td>
                            <td className="py-2 px-1.5 text-right">
                              <FrameNumInput
                                label={`On-Hit advantage mossa ${move.slotIndex}`}
                                value={move.onHitAdvantage}
                                onChange={(v) => updateMove(move.id, { onHitAdvantage: v })}
                                signed
                              />
                            </td>
                            <td className="py-2 pl-1.5 text-right">
                              <FrameNumInput
                                label={`On-Block advantage mossa ${move.slotIndex}`}
                                value={move.onBlockAdvantage}
                                onChange={(v) => updateMove(move.id, { onBlockAdvantage: v })}
                                signed
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Live Inline Validation Feedback */}
                {issues.length > 0 && (
                  <div
                    role="alert"
                    data-testid="balance-inline-alerts"
                    className="rounded-md border border-red-500/35 bg-red-950/35 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold text-red-300">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        Validatore Anti-Squilibrio: {issues.length} segnalazioni rilevate
                      </span>
                      <button
                        type="button"
                        onClick={() => setSubTab('validator')}
                        className="text-xs font-medium text-amber-300 hover:underline"
                      >
                        Apri Report Completo
                      </button>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-red-200/90">
                      {issues.slice(0, 3).map((iss) => (
                        <li key={iss.id} className="font-mono">
                          [{iss.code}] {iss.entityLabel} — {iss.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: 21 ACCESSORIES */}
      {subTab === 'accessories' && (
        <section className="glass-panel rounded-lg p-5">
          <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Matrice 21 Accessori — Modificatori Percentuali &amp; Flat
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Calibrati sul budget fisso 1000 HP. Il validatore segnala modificatori oltre ±30% o flat eccessivi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Filtra categoria accessori"
                value={accCategoryFilter}
                onChange={(e) => setAccCategoryFilter(e.target.value)}
                className="h-8 rounded border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-200"
              >
                <option value="all">Tutte le Categorie (21)</option>
                <option value="offense">Offensivi</option>
                <option value="guard">Guardia</option>
                <option value="meter">Risorse SP / JP</option>
                <option value="mobility">Mobilità</option>
                <option value="defense">Difesa</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'accessories_balance.json',
                    generateAccessoriesBalanceJson(accessories),
                    'application/json'
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900/70 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                accessories_balance.json
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 px-2">Attivo</th>
                  <th className="py-2 px-2">Nome Accessorio</th>
                  <th className="py-2 px-2">Statistica Target</th>
                  <th className="py-2 px-2">Tipo</th>
                  <th className="py-2 px-2 text-right">Valore</th>
                  <th className="py-2 pl-2">Note Bilanciamento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredAccessories.map((acc) => (
                  <tr key={acc.id} className="hover:bg-slate-900/60">
                    <td className="py-2 pr-2 font-mono text-slate-500 tabular-nums">
                      {String(acc.slotIndex).padStart(2, '0')}
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="checkbox"
                        aria-label={`Abilita accessorio ${acc.name}`}
                        checked={acc.enabled}
                        onChange={(e) =>
                          updateAccessory(acc.id, { enabled: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-amber-500"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        aria-label={`Nome accessorio ${acc.slotIndex}`}
                        value={acc.name}
                        onChange={(e) => updateAccessory(acc.id, { name: e.target.value })}
                        className="h-7 w-48 rounded border border-slate-700/80 bg-slate-950 px-2 text-xs font-medium text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <select
                        aria-label={`Statistica target ${acc.name}`}
                        value={acc.targetStat}
                        onChange={(e) =>
                          updateAccessory(acc.id, {
                            targetStat: e.target.value as AccessoryTargetStat,
                          })
                        }
                        className="h-7 rounded border border-slate-700/80 bg-slate-950 px-2 text-xs text-slate-200"
                      >
                        {(Object.keys(TARGET_STAT_LABELS) as AccessoryTargetStat[]).map((st) => (
                          <option key={st} value={st}>
                            {TARGET_STAT_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <select
                        aria-label={`Tipo modificatore ${acc.name}`}
                        value={acc.modifierType}
                        onChange={(e) =>
                          updateAccessory(acc.id, {
                            modifierType: e.target.value as AccessoryModifierType,
                          })
                        }
                        className="h-7 rounded border border-slate-700/80 bg-slate-950 px-2 font-mono text-xs text-slate-200"
                      >
                        <option value="percent">% Percent</option>
                        <option value="flat">Flat</option>
                      </select>
                    </td>
                    <td className="py-2 px-2 text-right">
                      <input
                        type="number"
                        aria-label={`Valore accessorio ${acc.name}`}
                        value={acc.value}
                        onChange={(e) =>
                          updateAccessory(acc.id, { value: Number(e.target.value) || 0 })
                        }
                        className="h-7 w-20 rounded border border-slate-700/80 bg-slate-950 px-2 text-right font-mono text-xs tabular-nums text-amber-300"
                      />
                    </td>
                    <td className="py-2 pl-2">
                      <input
                        type="text"
                        aria-label={`Note accessorio ${acc.name}`}
                        value={acc.notes}
                        onChange={(e) => updateAccessory(acc.id, { notes: e.target.value })}
                        className="h-7 w-full rounded border border-slate-800 bg-slate-950/60 px-2 text-xs text-slate-300"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: VALIDATOR & BALANCE DELTA */}
      {subTab === 'validator' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="glass-panel rounded-lg p-5 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white">
                Validatore Automatico Anti-Squilibrio
              </h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {errorCount} errori · {warningCount} avvisi
              </span>
            </div>

            {issues.length === 0 ? (
              <div className="mt-6 flex items-start gap-3 rounded-md border border-emerald-500/30 bg-emerald-950/30 p-4 text-xs text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Nessuna anomalia rilevata su moveset e accessori.</p>
                  <p className="mt-1 text-emerald-200/80">
                    Nessuna combo infinita rilevata, tutti i Jankie Link richiedono esattamente JP = 100 e i danni rispettano la curva 1000 HP.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-800">
                {issues.map((iss) => (
                  <li key={iss.id} className="py-3 first:pt-0">
                    <div className="flex items-start gap-2.5 text-xs">
                      <AlertTriangle
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          iss.severity === 'error' ? 'text-red-400' : 'text-amber-400'
                        }`}
                      />
                      <div>
                        <p className="font-semibold text-slate-100">
                          {iss.entityLabel}{' '}
                          <span className="font-mono text-[11px] text-slate-400">
                            · {iss.code}
                          </span>
                        </p>
                        <p className="mt-0.5 text-slate-300">{iss.message}</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="glass-panel rounded-lg p-5 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Report Delta (`BALANCE_DELTA.md`)
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                  {deltaReport.totalChanges} modifiche rispetto alla baseline Alpha 0.6
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'BALANCE_DELTA.md',
                    generateBalanceDeltaMarkdown(
                      baselineFighters,
                      fighters,
                      baselineAccessories,
                      accessories
                    ),
                    'text/markdown'
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-500 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                <Download className="h-3.5 w-3.5" />
                Scarica BALANCE_DELTA.md
              </button>
            </div>

            {deltaReport.totalChanges === 0 ? (
              <p className="mt-6 text-xs text-slate-400">
                Nessun delta presente. Modifica frame data, costi SP/JP, danni o accessori per generare il diff incrementale da applicare a C:\SLA senza toccare il core.
              </p>
            ) : (
              <div className="mt-4 max-h-[380px] space-y-3 overflow-auto pr-1 text-xs">
                {deltaReport.moveDeltas.map((md) => (
                  <div key={md.moveId} className="border-b border-slate-800/80 pb-2.5">
                    <p className="font-semibold text-slate-200">
                      {md.fighterName} — {md.moveName}
                    </p>
                    <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-400">
                      {md.changes.map((c, idx) => (
                        <li key={idx}>
                          {c.field}: <span className="text-slate-500">{c.before}</span> →{' '}
                          <span className="text-amber-300 font-semibold">{c.after}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {deltaReport.accessoryDeltas.map((ad) => (
                  <div key={ad.accessoryId} className="border-b border-slate-800/80 pb-2.5">
                    <p className="font-semibold text-slate-200">{ad.accessoryName}</p>
                    <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-400">
                      {ad.changes.map((c, idx) => (
                        <li key={idx}>
                          {c.field}: <span className="text-slate-500">{String(c.before)}</span> →{' '}
                          <span className="text-amber-300 font-semibold">{String(c.after)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function FrameNumInput({
  label,
  value,
  onChange,
  wide = false,
  signed = false,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  wide?: boolean;
  signed?: boolean;
}) {
  const colorClass = signed
    ? value > 0
      ? 'text-emerald-300'
      : value < 0
        ? 'text-red-300'
        : 'text-slate-200'
    : 'text-slate-100';

  return (
    <input
      type="number"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
      className={`h-7 ${wide ? 'w-12' : 'w-11'} rounded border border-slate-700/80 bg-slate-950/90 px-1 text-right font-mono text-[11px] tabular-nums focus:border-amber-500 focus:outline-none ${colorClass}`}
    />
  );
}
