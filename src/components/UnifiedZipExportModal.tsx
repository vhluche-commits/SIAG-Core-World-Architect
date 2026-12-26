import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Package, X } from 'lucide-react';
import {
  buildSlaZipArchive,
  downloadSlaZipBundle,
  getArenaFilename,
  type SlaExportFileKey,
} from '../core/slaExporters';
import { validateArenaLayout } from '../core/slaArena';
import { validateMovesetAndAccessories } from '../core/slaBalance';
import type { SlaProjectState } from '../core/slaTypes';

interface UnifiedZipExportModalProps {
  open: boolean;
  project: SlaProjectState;
  baseline: SlaProjectState;
  onClose: () => void;
}

export function UnifiedZipExportModal({
  open,
  project,
  baseline,
  onClose,
}: UnifiedZipExportModalProps) {
  const [selectedKeys, setSelectedKeys] = useState<SlaExportFileKey[]>([
    'moveset_balance',
    'accessories_balance',
    'balance_delta',
    'utility_ai_profiles',
    'arena_layout',
  ]);
  const [exporting, setExporting] = useState(false);
  const [exportedDone, setExportedDone] = useState(false);

  if (!open) return null;

  const activeArena =
    project.arenas.find((a) => a.arenaId === project.activeArenaId) ?? project.arenas[0];
  const arenaFilename = getArenaFilename(activeArena.arenaId);

  const balanceIssues = validateMovesetAndAccessories(project.fighters, project.accessories);
  const arenaIssues = validateArenaLayout(activeArena);
  const arenaErrors = arenaIssues.filter((i) => i.severity === 'error');

  const options: { key: SlaExportFileKey; filename: string; desc: string }[] = [
    {
      key: 'moveset_balance',
      filename: 'moveset_balance.json',
      desc: '16 slot Bunker (7 attivi × 15 mosse + eventuali bozze), frame data 60 FPS e tag TrainingComboDrill.',
    },
    {
      key: 'accessories_balance',
      filename: 'accessories_balance.json',
      desc: '21 accessori con modificatori percentuali/flat calibrati sui 1000 HP.',
    },
    {
      key: 'balance_delta',
      filename: 'BALANCE_DELTA.md',
      desc: 'Report incrementale dei delta rispetto alla baseline Alpha 0.6 (zero riscrittura core).',
    },
    {
      key: 'utility_ai_profiles',
      filename: 'utility_ai_profiles.json',
      desc: 'Profili Utility AI (pesi Close/Mid/Far, soglie parata/SP/L1, delay umano, anti-spam decay).',
    },
    {
      key: 'arena_layout',
      filename: arenaFilename,
      desc: `Layout metrico Godot 4.8 per ${activeArena.name} (spawn R=2.4m, prop 3DForge, trigger, camere).`,
    },
  ];

  const toggleKey = (key: SlaExportFileKey) => {
    setExportedDone(false);
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const { manifestJson } = buildSlaZipArchive(project, baseline, selectedKeys);

  const handleDownloadZip = async () => {
    if (selectedKeys.length === 0) return;
    setExporting(true);
    try {
      await downloadSlaZipBundle(project, baseline, selectedKeys);
      setExportedDone(true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Esporta Pacchetto SLA Core (.zip)"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-700 bg-[#0F141D]">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Esporta Pacchetto SLA Core (.zip)
              </h2>
              <p className="font-mono text-xs text-slate-400">
                The Slaughter~out!? · Godot 4.8 · data-only-no-core-rewrite
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi esportazione pacchetto zip"
            className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-700 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-auto p-6">
          {/* Validation Banner */}
          {balanceIssues.length === 0 && arenaErrors.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-md border border-emerald-500/30 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Controlli pre-export superati: 0 errori bilanciamento e 0 errori bounds/2.4m su {activeArena.name}.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Attenzione: rilevati {balanceIssues.length} avvisi/errori nel bilanciamento e {arenaErrors.length} errori bloccanti nell&apos;arena attiva. Puoi comunque esportare il pacchetto per debug.
              </span>
            </div>
          )}

          {/* File Selection */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300">
              File inclusi nell&apos;archivio .zip (più sla_bundle_manifest.json obbligatorio)
            </span>
            {options.map((opt) => {
              const checked = selectedKeys.includes(opt.key);
              return (
                <label
                  key={opt.key}
                  className="flex cursor-pointer items-start gap-3 rounded-md border border-slate-800 bg-slate-950/60 p-3 hover:border-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleKey(opt.key)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-amber-500"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-xs font-semibold text-amber-300">
                      {opt.filename}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-400">{opt.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>

          {/* Manifest Preview */}
          <div>
            <span className="block text-xs font-semibold text-slate-300">
              Anteprima sla_bundle_manifest.json
            </span>
            <pre
              data-testid="zip-manifest-preview"
              className="mt-2 max-h-44 overflow-auto rounded-md border border-slate-800 bg-[#070A0F] p-3 font-mono text-[11px] leading-relaxed text-slate-200"
            >
              {manifestJson}
            </pre>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-950/60 px-6 py-4">
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {exportedDone
              ? 'Archivio sla_core_data_bundle.zip scaricato.'
              : `${selectedKeys.length + 1} file pronti (incluso manifest)`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-slate-700 px-3.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Chiudi
            </button>
            <button
              type="button"
              disabled={exporting || selectedKeys.length === 0}
              onClick={handleDownloadZip}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-500 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Creazione .zip...' : 'Scarica Pacchetto SLA Core (.zip)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
