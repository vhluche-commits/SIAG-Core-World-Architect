import { useMemo, useState } from 'react';
import { Copy, Plus, Sliders, Trash2, Zap } from 'lucide-react';
import {
  evaluateUtilityActions,
  sampleDistanceCurves,
  UTILITY_ACTION_LABELS,
} from '../core/slaUtilityAi';
import type {
  DistanceBand,
  DistanceWeights,
  OpponentSimState,
  UtilityActionKey,
  UtilityAiProfile,
  UtilitySimInput,
} from '../core/slaTypes';

interface UtilityAiTunerProps {
  profiles: UtilityAiProfile[];
  onChange: (next: UtilityAiProfile[]) => void;
}

const BAND_LABELS: Record<DistanceBand, string> = {
  close: 'Close (<= 2.2m)',
  mid: 'Mid (2.2–5.0m)',
  far: 'Far (> 5.0m)',
};

const WEIGHT_KEYS: (keyof DistanceWeights)[] = [
  'attack_base',
  'guard_break',
  'special_sp',
  'jankie_link',
  'grab_proximity',
  'block',
  'dash_approach',
  'backdash',
];

export function UtilityAiTuner({ profiles, onChange }: UtilityAiTunerProps) {
  const [selectedId, setSelectedId] = useState<string>(profiles[0]?.id ?? '');
  const [sim, setSim] = useState<UtilitySimInput>({
    distanceMeters: 1.8,
    selfHp: 720,
    opponentHp: 580,
    selfSp: 55,
    selfJp: 75,
    opponentState: 'neutral',
    lastAction: null,
    repeatCount: 0,
  });

  const activeProfile = profiles.find((p) => p.id === selectedId) ?? profiles[0];

  const scores = useMemo(
    () => (activeProfile ? evaluateUtilityActions(activeProfile, sim) : []),
    [activeProfile, sim]
  );

  const curveSamples = useMemo(
    () => (activeProfile ? sampleDistanceCurves(activeProfile) : []),
    [activeProfile]
  );

  if (!activeProfile) return null;

  const updateProfile = (updater: (p: UtilityAiProfile) => UtilityAiProfile) => {
    onChange(profiles.map((p) => (p.id === activeProfile.id ? updater(p) : p)));
  };

  const updateBandWeight = (
    band: DistanceBand,
    key: keyof DistanceWeights,
    val: number
  ) => {
    const clamped = Math.max(0, Math.min(1.5, Number(val.toFixed(2))));
    updateProfile((p) => ({
      ...p,
      distanceWeights: {
        ...p.distanceWeights,
        [band]: {
          ...p.distanceWeights[band],
          [key]: clamped,
        },
      },
    }));
  };

  const handleAddProfile = () => {
    const idx = profiles.length + 1;
    const next: UtilityAiProfile = {
      ...structuredClone(activeProfile),
      id: `ai_custom_${idx}_${Date.now().toString().slice(-3)}`,
      name: `Profilo Custom ${idx}`,
      difficultyTier: 'custom',
      description: 'Profilo Utility AI personalizzato per The Slaughter~out!?.',
    };
    onChange([...profiles, next]);
    setSelectedId(next.id);
  };

  const handleDuplicate = () => {
    const copy: UtilityAiProfile = {
      ...structuredClone(activeProfile),
      id: `${activeProfile.id}_copy_${Date.now().toString().slice(-3)}`,
      name: `${activeProfile.name} (Copia)`,
    };
    onChange([...profiles, copy]);
    setSelectedId(copy.id);
  };

  const handleDelete = () => {
    if (profiles.length <= 1) return;
    const rest = profiles.filter((p) => p.id !== activeProfile.id);
    onChange(rest);
    setSelectedId(rest[0].id);
  };

  const topAction = scores[0];
  const maxScore = Math.max(1.2, ...scores.map((s) => s.finalScore));

  return (
    <div className="space-y-6">
      {/* Profile Selector Strip */}
      <section className="glass-panel rounded-lg p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Profili Utility AI"
          >
            {profiles.map((profile) => {
              const active = profile.id === activeProfile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedId(profile.id)}
                  className={`inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-md border px-3.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-amber-500 bg-amber-500 text-slate-950 font-semibold'
                      : 'border-slate-700 bg-slate-900/70 text-slate-200 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  <span>{profile.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAddProfile}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuovo Profilo
            </button>
            <button
              type="button"
              onClick={handleDuplicate}
              aria-label={`Duplica profilo ${activeProfile.name}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={profiles.length <= 1}
              aria-label={`Elimina profilo ${activeProfile.name}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-400 hover:border-red-500/50 hover:bg-red-950/40 hover:text-red-400 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Split: Left Parameters + Distance Matrix, Right Curves + Live Utility Simulator */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left Column: Core Personality & Thresholds */}
        <section className="min-w-0 space-y-6 xl:col-span-6">
          <div className="glass-panel rounded-lg p-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Parametri Comportamentali &amp; Soglie Utility AI
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-400">{activeProfile.id}</p>
              </div>
              <Sliders className="h-4 w-4 text-amber-400" aria-hidden="true" />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ai-profile-name" className="block text-xs text-slate-400">
                  Nome Profilo
                </label>
                <input
                  id="ai-profile-name"
                  type="text"
                  value={activeProfile.name}
                  onChange={(e) => updateProfile((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm font-medium text-white focus:border-amber-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ai-profile-tier" className="block text-xs text-slate-400">
                  Fascia Difficoltà / Archetipo
                </label>
                <select
                  id="ai-profile-tier"
                  value={activeProfile.difficultyTier}
                  onChange={(e) =>
                    updateProfile((p) => ({
                      ...p,
                      difficultyTier: e.target.value as UtilityAiProfile['difficultyTier'],
                    }))
                  }
                  className="mt-1 h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
                >
                  <option value="recluta">Recluta</option>
                  <option value="aggressivo">Aggressivo</option>
                  <option value="difensivo">Difensivo / Counter</option>
                  <option value="boss_torneo">Boss Torneo</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            </div>

            <div className="mt-3">
              <label htmlFor="ai-profile-desc" className="block text-xs text-slate-400">
                Note Profilo
              </label>
              <input
                id="ai-profile-desc"
                type="text"
                value={activeProfile.description}
                onChange={(e) => updateProfile((p) => ({ ...p, description: e.target.value }))}
                className="mt-1 h-9 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-xs text-slate-200"
              />
            </div>

            <div className="mt-5 grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2">
              <UtilitySliderField
                id="tune-block-thresh"
                label="Soglia Reazione Parata"
                valueDisplay={`${Math.round(activeProfile.blockReactionThreshold * 100)}%`}
                min={0.1}
                max={0.95}
                step={0.02}
                value={activeProfile.blockReactionThreshold}
                onChange={(v) => updateProfile((p) => ({ ...p, blockReactionThreshold: v }))}
              />
              <UtilitySliderField
                id="tune-gb-prop"
                label="Propensione Guard Break"
                valueDisplay={`${Math.round(activeProfile.guardBreakPropensity * 100)}%`}
                min={0.05}
                max={1.0}
                step={0.02}
                value={activeProfile.guardBreakPropensity}
                onChange={(v) => updateProfile((p) => ({ ...p, guardBreakPropensity: v }))}
              />
              <UtilitySliderField
                id="tune-sp-thresh"
                label="Soglia Spesa SP"
                valueDisplay={`${activeProfile.spSpendThreshold} SP`}
                min={25}
                max={100}
                step={5}
                value={activeProfile.spSpendThreshold}
                onChange={(v) => updateProfile((p) => ({ ...p, spSpendThreshold: v }))}
              />
              <UtilitySliderField
                id="tune-jl-urgency"
                label="Urgenza Jankie Link (JP=100)"
                valueDisplay={`${activeProfile.jankieLinkUrgencyWeight.toFixed(2)}x`}
                min={0.5}
                max={1.8}
                step={0.05}
                value={activeProfile.jankieLinkUrgencyWeight}
                onChange={(v) => updateProfile((p) => ({ ...p, jankieLinkUrgencyWeight: v }))}
              />
              <UtilitySliderField
                id="tune-l1-window"
                label="Finestra Sostituzione L1"
                valueDisplay={`${activeProfile.substitutionL1WindowMs} ms`}
                min={80}
                max={340}
                step={10}
                value={activeProfile.substitutionL1WindowMs}
                onChange={(v) => updateProfile((p) => ({ ...p, substitutionL1WindowMs: v }))}
              />
              <UtilitySliderField
                id="tune-l1-chance"
                label="Probabilità Sostituzione L1"
                valueDisplay={`${activeProfile.substitutionL1Chance}%`}
                min={0}
                max={100}
                step={2}
                value={activeProfile.substitutionL1Chance}
                onChange={(v) => updateProfile((p) => ({ ...p, substitutionL1Chance: v }))}
              />
              <UtilitySliderField
                id="tune-human-delay"
                label="Tempo Reazione Umana (Delay)"
                valueDisplay={`${activeProfile.humanReactionDelayMs} ms`}
                min={80}
                max={420}
                step={5}
                value={activeProfile.humanReactionDelayMs}
                onChange={(v) => updateProfile((p) => ({ ...p, humanReactionDelayMs: v }))}
              />
              <UtilitySliderField
                id="tune-antispam"
                label="Anti-Spam Decay (per ripetizione)"
                valueDisplay={`-${Math.round(activeProfile.antiSpamDecay * 100)}%`}
                min={0.05}
                max={0.75}
                step={0.02}
                value={activeProfile.antiSpamDecay}
                onChange={(v) => updateProfile((p) => ({ ...p, antiSpamDecay: v }))}
              />
            </div>
          </div>

          {/* Distance Weights Matrix */}
          <div className="glass-panel rounded-lg p-5">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white">
                Matrice Pesi Utility per Distanza (Close / Mid / Far)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Valori 0.00–1.50 esportati direttamente in utility_ai_profiles.json.
              </p>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                    <th className="py-2 pr-2">Azione</th>
                    {(['close', 'mid', 'far'] as DistanceBand[]).map((b) => (
                      <th key={b} className="py-2 px-2 text-right">
                        {BAND_LABELS[b]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {WEIGHT_KEYS.map((key) => (
                    <tr key={key} className="hover:bg-slate-900/50">
                      <td className="py-2 pr-2 font-medium text-slate-200">
                        {UTILITY_ACTION_LABELS[key]}
                      </td>
                      {(['close', 'mid', 'far'] as DistanceBand[]).map((band) => (
                        <td key={band} className="py-1.5 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            max={1.5}
                            step={0.05}
                            aria-label={`Peso ${UTILITY_ACTION_LABELS[key]} in fascia ${band}`}
                            value={activeProfile.distanceWeights[band][key]}
                            onChange={(e) =>
                              updateBandWeight(band, key, Number(e.target.value) || 0)
                            }
                            className="h-7 w-18 rounded border border-slate-700/80 bg-slate-950 px-2 text-right font-mono text-xs tabular-nums text-amber-300 focus:border-amber-500 focus:outline-none"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Right Column: Live Utility Score Simulator + Response Curve SVG */}
        <section className="min-w-0 space-y-6 xl:col-span-6">
          {/* Real-Time Utility Score Simulator */}
          <div className="glass-panel rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3.5">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Simulatore Punteggio Utility Live
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Imposta lo stato di combattimento per verificare in tempo reale quale azione vince lo scoring.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSim((s) => ({ ...s, selfJp: 100 }))}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
              >
                <Zap className="h-3.5 w-3.5" />
                Imposta JP = 100
              </button>
            </div>

            {/* Test State Controls */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <UtilitySliderField
                id="sim-distance"
                label="Distanza Avversario"
                valueDisplay={`${sim.distanceMeters.toFixed(1)} m`}
                min={0.6}
                max={8.5}
                step={0.1}
                value={sim.distanceMeters}
                onChange={(v) => setSim((s) => ({ ...s, distanceMeters: v }))}
              />
              <div>
                <label htmlFor="sim-opp-state" className="block text-xs text-slate-400">
                  Stato Avversario
                </label>
                <select
                  id="sim-opp-state"
                  value={sim.opponentState}
                  onChange={(e) =>
                    setSim((s) => ({
                      ...s,
                      opponentState: e.target.value as OpponentSimState,
                    }))
                  }
                  className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
                >
                  <option value="neutral">Neutral (Libero)</option>
                  <option value="attacking">In Attacco (Attiva Parata / L1)</option>
                  <option value="blocking">In Parata (Attiva Guard Break / Presa)</option>
                  <option value="knockdown">Atterrato (Knockdown)</option>
                </select>
              </div>
              <UtilitySliderField
                id="sim-self-hp"
                label="HP AI (su 1000)"
                valueDisplay={`${sim.selfHp} HP`}
                min={50}
                max={1000}
                step={25}
                value={sim.selfHp}
                onChange={(v) => setSim((s) => ({ ...s, selfHp: v }))}
              />
              <UtilitySliderField
                id="sim-opp-hp"
                label="HP Avversario (su 1000)"
                valueDisplay={`${sim.opponentHp} HP`}
                min={50}
                max={1000}
                step={25}
                value={sim.opponentHp}
                onChange={(v) => setSim((s) => ({ ...s, opponentHp: v }))}
              />
              <UtilitySliderField
                id="sim-self-sp"
                label="Barra SP AI"
                valueDisplay={`${sim.selfSp} SP`}
                min={0}
                max={100}
                step={5}
                value={sim.selfSp}
                onChange={(v) => setSim((s) => ({ ...s, selfSp: v }))}
              />
              <UtilitySliderField
                id="sim-self-jp"
                label="Barra JP AI (Trigger = 100)"
                valueDisplay={`${sim.selfJp} JP`}
                min={0}
                max={100}
                step={5}
                value={sim.selfJp}
                onChange={(v) => setSim((s) => ({ ...s, selfJp: v }))}
              />
              <div>
                <label htmlFor="sim-last-action" className="block text-xs text-slate-400">
                  Ultima Azione (Test Anti-Spam)
                </label>
                <select
                  id="sim-last-action"
                  value={sim.lastAction ?? ''}
                  onChange={(e) =>
                    setSim((s) => ({
                      ...s,
                      lastAction: (e.target.value || null) as UtilityActionKey | null,
                    }))
                  }
                  className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
                >
                  <option value="">Nessuna ripetizione</option>
                  {(Object.keys(UTILITY_ACTION_LABELS) as UtilityActionKey[]).map((k) => (
                    <option key={k} value={k}>
                      {UTILITY_ACTION_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <UtilitySliderField
                id="sim-repeat-count"
                label="Ripetizioni Consecutive"
                valueDisplay={`${sim.repeatCount}x`}
                min={0}
                max={4}
                step={1}
                value={sim.repeatCount}
                onChange={(v) => setSim((s) => ({ ...s, repeatCount: v }))}
              />
            </div>

            {/* Winning Action Readout */}
            {topAction && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3">
                <div>
                  <span className="block font-mono text-[11px] text-amber-300">
                    AZIONE SELEZIONATA DALLA UTILITY AI
                  </span>
                  <strong
                    data-testid="utility-winner-label"
                    className="text-base font-bold text-white"
                  >
                    {topAction.label}
                  </strong>
                  <span className="ml-2 text-xs text-slate-300">{topAction.reason}</span>
                </div>
                <span
                  data-testid="utility-winner-score"
                  className="font-mono text-xl font-bold text-amber-400 tabular-nums"
                >
                  {topAction.finalScore.toFixed(3)}
                </span>
              </div>
            )}

            {/* Ranked Action Score Bars */}
            <div className="mt-4 space-y-2.5">
              {scores.map((item, idx) => {
                const widthPct = Math.min(100, (item.finalScore / maxScore) * 100);
                const isWinner = idx === 0 && item.eligible;
                return (
                  <div key={item.action} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={
                          isWinner
                            ? 'font-semibold text-amber-300'
                            : item.eligible
                              ? 'text-slate-200'
                              : 'text-slate-500'
                        }
                      >
                        {item.label}
                        <span className="ml-2 text-[11px] text-slate-400">{item.reason}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-200 shrink-0">
                        {item.finalScore.toFixed(3)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-xs bg-slate-900">
                      <div
                        className={`h-full transition-all duration-150 ${
                          isWinner
                            ? 'bg-amber-500'
                            : item.eligible
                              ? 'bg-sky-500/80'
                              : 'bg-slate-700'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Response Curves Visualization across Distance */}
          <div className="glass-panel rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-white">
                Curve di Risposta Utility vs Distanza (0.8m – 8.0m)
              </h2>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-400">
                <span className="text-amber-400">― Attacco</span>
                <span className="text-sky-400">― Dash</span>
                <span className="text-emerald-400">― Parata</span>
                <span className="text-red-400">― Speciale SP</span>
              </div>
            </div>

            <div className="mt-3 overflow-hidden rounded border border-slate-800 bg-[#0B0F17] p-3">
              <svg
                data-testid="utility-curve-svg"
                viewBox="0 0 540 190"
                className="h-[180px] w-full"
                role="img"
                aria-label="Grafico curve di risposta Utility AI per distanza"
              >
                {/* Horizontal gridlines */}
                {[0.25, 0.5, 0.75, 1.0].map((val) => {
                  const y = 160 - val * 135;
                  return (
                    <g key={val}>
                      <line
                        x1={38}
                        y1={y}
                        x2={520}
                        y2={y}
                        stroke="#1E293B"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={32}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-500 font-mono text-[9px]"
                      >
                        {val.toFixed(2)}
                      </text>
                    </g>
                  );
                })}

                {/* Band divider lines at 2.2m and 5.0m */}
                {[
                  { d: 2.2, label: '2.2m' },
                  { d: 5.0, label: '5.0m' },
                ].map(({ d, label }) => {
                  const x = 38 + ((d - 0.8) / (8.0 - 0.8)) * 482;
                  return (
                    <g key={label}>
                      <line x1={x} y1={16} x2={x} y2={160} stroke="#334155" strokeDasharray="4 3" />
                      <text
                        x={x}
                        y={176}
                        textAnchor="middle"
                        className="fill-slate-400 font-mono text-[9px]"
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}

                {/* Curves */}
                {(
                  [
                    { key: 'attack_base', color: '#F59E0B' },
                    { key: 'dash_approach', color: '#38BDF8' },
                    { key: 'block', color: '#34D399' },
                    { key: 'special_sp', color: '#F87171' },
                  ] as const
                ).map(({ key, color }) => {
                  const points = curveSamples
                    .map((pt) => {
                      const x = 38 + ((pt.distance - 0.8) / (8.0 - 0.8)) * 482;
                      const y = 160 - Math.min(1.1, pt[key]) * 135;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <polyline
                      key={key}
                      fill="none"
                      stroke={color}
                      strokeWidth={2}
                      points={points}
                    />
                  );
                })}
              </svg>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function UtilitySliderField({
  id,
  label,
  valueDisplay,
  min,
  max,
  step,
  value,
  onChange,
}: {
  id: string;
  label: string;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="text-slate-300">
          {label}
        </label>
        <span className="font-mono font-semibold text-amber-300 tabular-nums">
          {valueDisplay}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 h-1.5 w-full cursor-pointer accent-amber-500"
      />
    </div>
  );
}
