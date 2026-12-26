import { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { downloadTextFile } from '../core/slaExporters';

export type SlaPreviewTab =
  | 'moveset_balance.json'
  | 'accessories_balance.json'
  | 'BALANCE_DELTA.md'
  | 'utility_ai_profiles.json'
  | 'arena_layout'
  | 'sla_bundle_manifest.json';

interface ArtifactPreviewDrawerProps {
  open: boolean;
  activeTab: SlaPreviewTab;
  arenaFilename: string;
  artifacts: Record<SlaPreviewTab, string>;
  onSelectTab: (tab: SlaPreviewTab) => void;
  onClose: () => void;
}

export function ArtifactPreviewDrawer({
  open,
  activeTab,
  arenaFilename,
  artifacts,
  onSelectTab,
  onClose,
}: ArtifactPreviewDrawerProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const tabs: { id: SlaPreviewTab; filename: string; mime: string }[] = [
    { id: 'moveset_balance.json', filename: 'moveset_balance.json', mime: 'application/json' },
    { id: 'accessories_balance.json', filename: 'accessories_balance.json', mime: 'application/json' },
    { id: 'BALANCE_DELTA.md', filename: 'BALANCE_DELTA.md', mime: 'text/markdown' },
    { id: 'utility_ai_profiles.json', filename: 'utility_ai_profiles.json', mime: 'application/json' },
    { id: 'arena_layout', filename: arenaFilename, mime: 'application/json' },
    { id: 'sla_bundle_manifest.json', filename: 'sla_bundle_manifest.json', mime: 'application/json' },
  ];

  const currentTab = tabs.find((t) => t.id === activeTab) ?? tabs[0];
  const content = artifacts[currentTab.id] ?? '';
  const lineCount = content.split('\n').length;
  const byteSize = new Blob([content]).size;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Anteprima file SLA Godot 4.8"
    >
      <div className="flex h-full w-full max-w-4xl flex-col border-l border-slate-800 bg-[#0D1119]">
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white">
              Ispezione File Data-Only — C:\SLA
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
              {currentTab.filename} · {lineCount} righe · {(byteSize / 1024).toFixed(1)} KB
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi anteprima file"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/60 px-6 py-2.5">
          <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="File SLA">
            {tabs.map((tab) => {
              const isActive = tab.id === currentTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    onSelectTab(tab.id);
                    setCopied(false);
                  }}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 font-mono text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {tab.filename}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiato' : 'Copia'}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(currentTab.filename, content, currentTab.mime)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Download className="h-3.5 w-3.5" />
              Scarica
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#070A0F] p-6">
          <pre
            data-testid="artifact-preview-code"
            className="font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap break-words"
          >
            {content}
          </pre>
        </div>
      </div>
    </div>
  );
}
