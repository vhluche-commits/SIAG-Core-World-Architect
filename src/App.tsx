import { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Cpu,
  Download,
  FileCode2,
  Menu,
  Package,
  RotateCcw,
  Swords,
  X,
} from 'lucide-react';
import { validateArenaLayout } from './core/slaArena';
import { generateBalanceDeltaMarkdown, validateMovesetAndAccessories } from './core/slaBalance';
import {
  downloadTextFile,
  generateAccessoriesBalanceJson,
  generateArenaLayoutJson,
  generateMovesetBalanceJson,
  generateSlaBundleManifest,
  generateUtilityAiProfilesJson,
  getArenaFilename,
} from './core/slaExporters';
import { createInitialSlaProject } from './core/slaSeed';
import type { SlaModule, SlaProjectState } from './core/slaTypes';
import { ArenaPlanner3D } from './components/ArenaPlanner3D';
import { ArtifactPreviewDrawer, type SlaPreviewTab } from './components/ArtifactPreviewDrawer';
import { MovesetBalancer } from './components/MovesetBalancer';
import { UnifiedZipExportModal } from './components/UnifiedZipExportModal';
import { UtilityAiTuner } from './components/UtilityAiTuner';

const STORAGE_KEY = 'sla_architect_state_v2';

function loadSavedSlaState(): SlaProjectState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSlaProject();
    const parsed = JSON.parse(raw) as SlaProjectState;
    if (
      parsed &&
      Array.isArray(parsed.fighters) &&
      parsed.fighters.length === 16 &&
      Array.isArray(parsed.accessories) &&
      parsed.accessories.length === 21 &&
      Array.isArray(parsed.utilityProfiles) &&
      parsed.utilityProfiles.length > 0 &&
      Array.isArray(parsed.arenas) &&
      parsed.arenas.length > 0
    ) {
      return parsed;
    }
  } catch {
    // Fallback to clean Alpha 0.6 baseline
  }
  return createInitialSlaProject();
}

const MODULE_META: Record<SlaModule, { title: string; defaultTab: SlaPreviewTab }> = {
  balancer: {
    title: 'Moveset, Accessories & Frame Data Balancer',
    defaultTab: 'moveset_balance.json',
  },
  utility_ai: {
    title: 'Utility AI Weight & Personality Tuner',
    defaultTab: 'utility_ai_profiles.json',
  },
  arena_3d: {
    title: '3D Arena Layout & Trigger Planner',
    defaultTab: 'arena_layout',
  },
};

export default function App() {
  const baseline = useMemo(() => createInitialSlaProject(), []);
  const [project, setProject] = useState<SlaProjectState>(() => loadSavedSlaState());
  const [activeModule, setActiveModule] = useState<SlaModule>('balancer');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<SlaPreviewTab>('moveset_balance.json');
  const [zipModalOpen, setZipModalOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore storage quota errors
    }
  }, [project]);

  const activeArena =
    project.arenas.find((a) => a.arenaId === project.activeArenaId) ?? project.arenas[0];
  const arenaFilename = getArenaFilename(activeArena.arenaId);

  const artifacts = useMemo<Record<SlaPreviewTab, string>>(() => {
    const balanceIssues = validateMovesetAndAccessories(project.fighters, project.accessories);
    const arenaErrors = validateArenaLayout(activeArena).filter(
      (i) => i.severity === 'error'
    ).length;
    const files = [
      'moveset_balance.json',
      'accessories_balance.json',
      'BALANCE_DELTA.md',
      'utility_ai_profiles.json',
      arenaFilename,
      'sla_bundle_manifest.json',
    ];
    return {
      'moveset_balance.json': generateMovesetBalanceJson(project.fighters),
      'accessories_balance.json': generateAccessoriesBalanceJson(project.accessories),
      'BALANCE_DELTA.md': generateBalanceDeltaMarkdown(
        baseline.fighters,
        project.fighters,
        baseline.accessories,
        project.accessories
      ),
      'utility_ai_profiles.json': generateUtilityAiProfilesJson(project.utilityProfiles),
      arena_layout: generateArenaLayoutJson(activeArena),
      'sla_bundle_manifest.json': generateSlaBundleManifest(
        files,
        balanceIssues.length,
        arenaErrors
      ),
    };
  }, [project, baseline, activeArena, arenaFilename]);

  const openPreview = (tab: SlaPreviewTab) => {
    setPreviewTab(tab);
    setPreviewOpen(true);
  };

  const handleResetBaseline = () => {
    setProject(createInitialSlaProject());
    setConfirmReset(false);
  };

  const activeFightersCount = project.fighters.filter((f) => f.status === 'active').length;

  const navItems: { id: SlaModule; label: string; meta: string; Icon: typeof Swords }[] = [
    {
      id: 'balancer',
      label: 'Moveset & Accessories',
      meta: `${activeFightersCount}/16 Bunker · 21 acc.`,
      Icon: Swords,
    },
    {
      id: 'utility_ai',
      label: 'Utility AI Tuner',
      meta: `${project.utilityProfiles.length} profili · utility_ai`,
      Icon: Cpu,
    },
    {
      id: 'arena_3d',
      label: '3D Arena Planner',
      meta: `${activeArena.widthMeters}×${activeArena.depthMeters}m · Godot 4.8`,
      Icon: Compass,
    },
  ];

  const currentMeta = MODULE_META[activeModule];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0D1119] text-slate-200">
      <div className="flex h-14 items-center justify-between border-b border-slate-800 px-5">
        <span className="whitespace-nowrap font-display text-[13.5px] font-bold text-white">
          SIAG Core &amp; World Architect
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Chiudi menu di navigazione"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* SLA ID | ME Context Block */}
      <div className="border-b border-slate-800/80 px-5 py-3 text-xs">
        <div className="font-semibold text-amber-400">The Slaughter~out!?</div>
        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
          Terminale ID | ME · Godot 4.8 · Alpha 0.6
        </div>
      </div>

      <nav aria-label="Moduli SLA Data-Only" className="flex-1 space-y-1 p-3">
        <div className="px-2.5 py-2 text-xs font-medium text-slate-500">Moduli Data-Only</div>
        {navItems.map(({ id, label, meta, Icon }) => {
          const active = activeModule === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveModule(id);
                setMobileMenuOpen(false);
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                active
                  ? 'bg-amber-500/15 text-white border border-amber-500/40'
                  : 'border border-transparent text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <Icon
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  active ? 'text-amber-400' : 'text-slate-500'
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{label}</span>
                <span className="mt-0.5 block truncate font-mono text-[11px] tabular-nums text-slate-400">
                  {meta}
                </span>
              </span>
            </button>
          );
        })}

        {/* Quick File Access */}
        <div className="pt-5">
          <div className="px-2.5 py-2 text-xs font-medium text-slate-500">
            Esportazione Singola (C:\SLA)
          </div>
          <div className="space-y-1">
            {(
              [
                { tab: 'moveset_balance.json' as const, file: 'moveset_balance.json', mime: 'application/json' },
                { tab: 'accessories_balance.json' as const, file: 'accessories_balance.json', mime: 'application/json' },
                { tab: 'BALANCE_DELTA.md' as const, file: 'BALANCE_DELTA.md', mime: 'text/markdown' },
                { tab: 'utility_ai_profiles.json' as const, file: 'utility_ai_profiles.json', mime: 'application/json' },
                { tab: 'arena_layout' as const, file: arenaFilename, mime: 'application/json' },
              ]
            ).map(({ tab, file, mime }) => (
              <div
                key={tab}
                className="flex items-center justify-between gap-1 rounded-md px-2.5 py-1.5 text-xs hover:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() => {
                    openPreview(tab);
                    setMobileMenuOpen(false);
                  }}
                  className="truncate font-mono text-[11px] text-left text-slate-300 hover:text-amber-300"
                >
                  {file}
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(file, artifacts[tab], mime)}
                  aria-label={`Scarica ${file}`}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </nav>

      {/* Bottom Reset Action */}
      <div className="space-y-2 border-t border-slate-800 p-4">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-medium text-slate-400 transition-colors hover:bg-slate-900 hover:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Ripristina Baseline Alpha 0.6
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleResetBaseline}
              className="h-8 flex-1 rounded-md bg-red-600 px-2 text-xs font-semibold text-white hover:bg-red-500"
            >
              Conferma Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="h-8 rounded-md border border-slate-700 px-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Annulla
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#090C11] text-slate-100 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:block lg:w-[276px] lg:border-r lg:border-slate-800">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu laterale"
        >
          <div className="w-72 max-w-[84vw] border-r border-slate-800 bg-[#0D1119]">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Chiudi menu"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-[276px]">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary unified ZIP export + Preview on right */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-800 bg-[#0D1119]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Apri menu di navigazione"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden whitespace-nowrap font-mono text-xs text-amber-400 sm:inline">
                ID | ME
              </span>
              <span aria-hidden="true" className="hidden text-slate-600 sm:inline">
                /
              </span>
              <h1 className="truncate font-semibold text-white">{currentMeta.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openPreview(currentMeta.defaultTab)}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ispeziona File</span>
              <span className="sm:hidden">File</span>
            </button>
            <button
              type="button"
              onClick={() => setZipModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-amber-500 px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <Package className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Esporta Pacchetto SLA Core (.zip)</span>
              <span className="md:hidden">Esporta .zip</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeModule === 'balancer' && (
            <MovesetBalancer
              fighters={project.fighters}
              baselineFighters={baseline.fighters}
              accessories={project.accessories}
              baselineAccessories={baseline.accessories}
              onChangeFighters={(nextFighters) =>
                setProject((prev) => ({
                  ...prev,
                  updatedAt: new Date().toISOString(),
                  fighters: nextFighters,
                }))
              }
              onChangeAccessories={(nextAccessories) =>
                setProject((prev) => ({
                  ...prev,
                  updatedAt: new Date().toISOString(),
                  accessories: nextAccessories,
                }))
              }
              onOpenPreview={openPreview}
            />
          )}

          {activeModule === 'utility_ai' && (
            <UtilityAiTuner
              profiles={project.utilityProfiles}
              onChange={(nextProfiles) =>
                setProject((prev) => ({
                  ...prev,
                  updatedAt: new Date().toISOString(),
                  utilityProfiles: nextProfiles,
                }))
              }
            />
          )}

          {activeModule === 'arena_3d' && (
            <ArenaPlanner3D
              arenas={project.arenas}
              activeArenaId={project.activeArenaId}
              onSelectArena={(arenaId) =>
                setProject((prev) => ({ ...prev, activeArenaId: arenaId }))
              }
              onChangeArenas={(nextArenas) =>
                setProject((prev) => ({
                  ...prev,
                  updatedAt: new Date().toISOString(),
                  arenas: nextArenas,
                }))
              }
            />
          )}
        </main>
      </div>

      <ArtifactPreviewDrawer
        open={previewOpen}
        activeTab={previewTab}
        arenaFilename={arenaFilename}
        artifacts={artifacts}
        onSelectTab={setPreviewTab}
        onClose={() => setPreviewOpen(false)}
      />

      <UnifiedZipExportModal
        open={zipModalOpen}
        project={project}
        baseline={baseline}
        onClose={() => setZipModalOpen(false)}
      />
    </div>
  );
}
