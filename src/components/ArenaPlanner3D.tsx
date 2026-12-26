import { useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  Box,
  Camera,
  CheckCircle2,
  Download,
  Flame,
  MousePointer2,
  Plus,
  Trash2,
} from 'lucide-react';
import { validateArenaLayout } from '../core/slaArena';
import {
  downloadTextFile,
  generateArenaLayoutJson,
  getArenaFilename,
} from '../core/slaExporters';
import type {
  ArenaCameraAnchor,
  ArenaLayout,
  ArenaProp,
  ArenaTrigger,
  ArenaTriggerKind,
  CameraAnchorKind,
  PropBodyType,
} from '../core/slaTypes';

interface ArenaPlanner3DProps {
  arenas: ArenaLayout[];
  activeArenaId: string;
  onSelectArena: (arenaId: string) => void;
  onChangeArenas: (next: ArenaLayout[]) => void;
}

type PlaceMode = 'select' | 'prop' | 'trigger' | 'camera';

type SelectedEntity =
  | { type: 'spawn'; id: string }
  | { type: 'prop'; id: string }
  | { type: 'trigger'; id: string }
  | { type: 'camera'; id: string }
  | null;

const FORGE_PRESETS = [
  { label: 'Relitto Berlina (RigidBody3D)', asset: '3DForge_Sedan_Wreck_01', body: 'RigidBody3D' as PropBodyType, r: 1.35, h: 1.45, hp: 240, destructible: true },
  { label: 'Barriera Jersey (StaticBody3D)', asset: '3DForge_Concrete_Barrier_B', body: 'StaticBody3D' as PropBodyType, r: 0.95, h: 1.1, hp: 0, destructible: false },
  { label: 'Fusto Esplosivo (RigidBody3D)', asset: '3DForge_OilDrum_Explosive', body: 'RigidBody3D' as PropBodyType, r: 0.55, h: 1.05, hp: 90, destructible: true },
  { label: 'Cassa Logistica (RigidBody3D)', asset: '3DForge_Cargo_Crate_Steel', body: 'RigidBody3D' as PropBodyType, r: 0.8, h: 1.2, hp: 150, destructible: true },
  { label: 'Palo Luce Industriale (StaticBody3D)', asset: '3DForge_LightPole_Industrial', body: 'StaticBody3D' as PropBodyType, r: 0.45, h: 4.5, hp: 0, destructible: false },
  { label: 'Rack Terminale Bunker (RigidBody3D)', asset: '3DForge_Bunker_Rack_02', body: 'RigidBody3D' as PropBodyType, r: 0.9, h: 2.1, hp: 180, destructible: true },
];

const TRIGGER_LABELS: Record<ArenaTriggerKind, string> = {
  hazard_burn: 'Hazard Ustione',
  slow_zone: 'Zona Rallentamento (Olio)',
  sp_vent: 'Condotto Ricarica SP',
  wall_bounce_pad: 'Wall Bounce Pad',
};

const SVG_W = 760;
const SVG_H = 520;
const PAD = 52;

export function ArenaPlanner3D({
  arenas,
  activeArenaId,
  onSelectArena,
  onChangeArenas,
}: ArenaPlanner3DProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [placeMode, setPlaceMode] = useState<PlaceMode>('select');
  const [selected, setSelected] = useState<SelectedEntity>(null);
  const [dragging, setDragging] = useState<SelectedEntity>(null);
  const [presetIdx, setPresetIdx] = useState<number>(2); // Fusto Esplosivo RigidBody3D default
  const [triggerKind, setTriggerKind] = useState<ArenaTriggerKind>('hazard_burn');
  const [cameraKind, setCameraKind] = useState<CameraAnchorKind>('neutral');
  const [cursorMeters, setCursorMeters] = useState<{ x: number; z: number } | null>(null);

  const arena = arenas.find((a) => a.arenaId === activeArenaId) ?? arenas[0];

  const issues = useMemo(() => (arena ? validateArenaLayout(arena) : []), [arena]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const violatingEntityIds = useMemo(
    () => new Set(issues.filter((i) => i.entityId).map((i) => i.entityId!)),
    [issues]
  );

  if (!arena) return null;

  const updateArena = (updater: (a: ArenaLayout) => ArenaLayout) => {
    onChangeArenas(arenas.map((a) => (a.arenaId === arena.arenaId ? updater(a) : a)));
  };

  // Metric-to-SVG projection (Godot: +X right, -Z up/forward)
  const scale = Math.min(
    (SVG_W - PAD * 2) / Math.max(8, arena.widthMeters),
    (SVG_H - PAD * 2) / Math.max(8, arena.depthMeters)
  );
  const centerX = SVG_W / 2;
  const centerY = SVG_H / 2;

  const worldToSvg = (x: number, z: number) => ({
    sx: centerX + x * scale,
    sy: centerY + z * scale, // -Z goes UP (forward in Godot), +Z goes DOWN
  });

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * SVG_W;
    const sy = ((clientY - rect.top) / rect.height) * SVG_H;
    const wx = Math.round(((sx - centerX) / scale) * 10) / 10;
    const wz = Math.round(((sy - centerY) / scale) * 10) / 10;
    return { x: wx, z: wz };
  };

  const handleCanvasPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const { x, z } = clientToWorld(e.clientX, e.clientY);
    if (placeMode === 'prop') {
      const preset = FORGE_PRESETS[presetIdx] ?? FORGE_PRESETS[0];
      const nextProp: ArenaProp = {
        id: `prop_${Date.now().toString().slice(-4)}`,
        name: preset.label.split('(')[0].trim(),
        asset3DForge: preset.asset,
        bodyType: preset.body,
        position: { x, y: arena.minY, z },
        radiusMeters: preset.r,
        heightMeters: preset.h,
        destructible: preset.destructible,
        hp: preset.hp,
      };
      updateArena((a) => ({ ...a, props: [...a.props, nextProp] }));
      setSelected({ type: 'prop', id: nextProp.id });
      setPlaceMode('select');
    } else if (placeMode === 'trigger') {
      const nextTrig: ArenaTrigger = {
        id: `trig_${Date.now().toString().slice(-4)}`,
        name: TRIGGER_LABELS[triggerKind],
        kind: triggerKind,
        position: { x, y: arena.minY, z },
        radiusMeters: 1.6,
        intensity: 15,
      };
      updateArena((a) => ({ ...a, triggers: [...a.triggers, nextTrig] }));
      setSelected({ type: 'trigger', id: nextTrig.id });
      setPlaceMode('select');
    } else if (placeMode === 'camera') {
      const nextCam: ArenaCameraAnchor = {
        id: `cam_${Date.now().toString().slice(-4)}`,
        kind: cameraKind,
        label: `Camera ${cameraKind.toUpperCase()}`,
        position: { x, y: 2.6, z },
        lookAt: { x: 0, y: 1.1, z: 0 },
        fovDeg: 46,
      };
      updateArena((a) => ({ ...a, cameraAnchors: [...a.cameraAnchors, nextCam] }));
      setSelected({ type: 'camera', id: nextCam.id });
      setPlaceMode('select');
    }
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pt = clientToWorld(e.clientX, e.clientY);
    setCursorMeters(pt);
    if (!dragging) return;

    if (dragging.type === 'spawn') {
      updateArena((a) => ({
        ...a,
        spawns: a.spawns.map((s) =>
          s.id === dragging.id ? { ...s, position: { ...s.position, x: pt.x, z: pt.z } } : s
        ),
      }));
    } else if (dragging.type === 'prop') {
      updateArena((a) => ({
        ...a,
        props: a.props.map((p) =>
          p.id === dragging.id ? { ...p, position: { ...p.position, x: pt.x, z: pt.z } } : p
        ),
      }));
    } else if (dragging.type === 'trigger') {
      updateArena((a) => ({
        ...a,
        triggers: a.triggers.map((t) =>
          t.id === dragging.id ? { ...t, position: { ...t.position, x: pt.x, z: pt.z } } : t
        ),
      }));
    } else if (dragging.type === 'camera') {
      updateArena((a) => ({
        ...a,
        cameraAnchors: a.cameraAnchors.map((c) =>
          c.id === dragging.id ? { ...c, position: { ...c.position, x: pt.x, z: pt.z } } : c
        ),
      }));
    }
  };

  const handleCreateArenaVariant = () => {
    const num = arenas.length + 1;
    const id = `arena_variante_${String(num).padStart(2, '0')}`;
    const clone: ArenaLayout = {
      ...structuredClone(arena),
      arenaId: id,
      name: `Arena Variante ${String(num).padStart(2, '0')}`,
    };
    onChangeArenas([...arenas, clone]);
    onSelectArena(id);
    setSelected(null);
  };

  const handleDeleteSelected = () => {
    if (!selected || selected.type === 'spawn') return;
    if (selected.type === 'prop') {
      updateArena((a) => ({ ...a, props: a.props.filter((p) => p.id !== selected.id) }));
    } else if (selected.type === 'trigger') {
      updateArena((a) => ({ ...a, triggers: a.triggers.filter((t) => t.id !== selected.id) }));
    } else if (selected.type === 'camera') {
      updateArena((a) => ({
        ...a,
        cameraAnchors: a.cameraAnchors.filter((c) => c.id !== selected.id),
      }));
    }
    setSelected(null);
  };

  const selectedSpawn =
    selected?.type === 'spawn' ? arena.spawns.find((s) => s.id === selected.id) ?? null : null;
  const selectedProp =
    selected?.type === 'prop' ? arena.props.find((p) => p.id === selected.id) ?? null : null;
  const selectedTrigger =
    selected?.type === 'trigger'
      ? arena.triggers.find((t) => t.id === selected.id) ?? null
      : null;
  const selectedCamera =
    selected?.type === 'camera'
      ? arena.cameraAnchors.find((c) => c.id === selected.id) ?? null
      : null;

  const arenaFilename = getArenaFilename(arena.arenaId);

  const halfW = arena.widthMeters / 2;
  const halfD = arena.depthMeters / 2;
  const playableHalfW = halfW - arena.ringMarginMeters;
  const playableHalfD = halfD - arena.ringMarginMeters;
  const outerTL = worldToSvg(-halfW, -halfD);
  const innerTL = worldToSvg(-playableHalfW, -playableHalfD);

  return (
    <div className="space-y-6">
      {/* Arena Header & Bounds Configuration */}
      <section className="glass-panel rounded-lg p-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="arena-selector" className="block text-[11px] text-slate-400">
                Arena Attiva (10 Slot Pipeline)
              </label>
              <select
                id="arena-selector"
                value={arena.arenaId}
                onChange={(e) => {
                  onSelectArena(e.target.value);
                  setSelected(null);
                }}
                className="mt-1 h-9 rounded-md border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-white"
              >
                {arenas.map((a) => (
                  <option key={a.arenaId} value={a.arenaId}>
                    {a.name} ({a.arenaId})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="arena-id-input" className="block text-[11px] text-slate-400">
                arena_id (File Export)
              </label>
              <input
                id="arena-id-input"
                type="text"
                value={arena.arenaId}
                onChange={(e) => {
                  const clean = e.target.value.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
                  if (!clean) return;
                  const oldId = arena.arenaId;
                  onChangeArenas(
                    arenas.map((a) => (a.arenaId === oldId ? { ...a, arenaId: clean } : a))
                  );
                  onSelectArena(clean);
                }}
                className="mt-1 h-9 w-40 rounded-md border border-slate-700 bg-slate-950 px-2.5 font-mono text-xs text-amber-300"
              />
            </div>

            <div className="flex items-end gap-2">
              <div>
                <label htmlFor="arena-w" className="block text-[11px] text-slate-400">
                  Largh. X (m)
                </label>
                <input
                  id="arena-w"
                  type="number"
                  min={10}
                  max={40}
                  value={arena.widthMeters}
                  onChange={(e) =>
                    updateArena((a) => ({ ...a, widthMeters: Number(e.target.value) || 20 }))
                  }
                  className="mt-1 h-9 w-16 rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono text-xs tabular-nums text-white"
                />
              </div>
              <div>
                <label htmlFor="arena-d" className="block text-[11px] text-slate-400">
                  Prof. Z (m)
                </label>
                <input
                  id="arena-d"
                  type="number"
                  min={10}
                  max={32}
                  value={arena.depthMeters}
                  onChange={(e) =>
                    updateArena((a) => ({ ...a, depthMeters: Number(e.target.value) || 16 }))
                  }
                  className="mt-1 h-9 w-16 rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono text-xs tabular-nums text-white"
                />
              </div>
              <div>
                <label htmlFor="arena-kill-y" className="block text-[11px] text-slate-400">
                  kill_plane_y
                </label>
                <input
                  id="arena-kill-y"
                  type="number"
                  step={0.5}
                  value={arena.killPlaneY}
                  onChange={(e) =>
                    updateArena((a) => ({ ...a, killPlaneY: Number(e.target.value) }))
                  }
                  className="mt-1 h-9 w-18 rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono text-xs tabular-nums text-red-300"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCreateArenaVariant}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuova Variante
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  arenaFilename,
                  generateArenaLayoutJson(arena),
                  'application/json'
                )
              }
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Download className="h-3.5 w-3.5" />
              Esporta {arenaFilename}
            </button>
          </div>
        </div>
      </section>

      {/* Main Workspace: Left Tools & Inspector, Right Top-Down Godot Metric Map */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left: Placement Tools & Selected Entity Inspector */}
        <aside className="min-w-0 space-y-5 xl:col-span-4">
          <section className="glass-panel rounded-lg p-4">
            <h2 className="text-sm font-semibold text-white">Strumenti Arena 3D (Metri Godot)</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Seleziona uno strumento e clicca sulla mappa metrica, oppure trascina gli elementi esistenti.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {[
                { id: 'select' as const, label: 'Sposta / Ispeziona', Icon: MousePointer2 },
                { id: 'prop' as const, label: 'Piazza Prop 3DForge', Icon: Box },
                { id: 'trigger' as const, label: 'Piazza Trigger', Icon: Flame },
                { id: 'camera' as const, label: 'Ancora Camera', Icon: Camera },
              ].map(({ id, label, Icon }) => {
                const active = placeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPlaceMode(id)}
                    className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500 text-slate-950 font-semibold'
                        : 'border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            {placeMode === 'prop' && (
              <div className="mt-3 border-t border-slate-800 pt-3">
                <label htmlFor="forge-asset-select" className="block text-xs text-slate-400">
                  Preset Asset 3DForge
                </label>
                <select
                  id="forge-asset-select"
                  value={presetIdx}
                  onChange={(e) => setPresetIdx(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
                >
                  {FORGE_PRESETS.map((p, i) => (
                    <option key={p.asset} value={i}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {placeMode === 'trigger' && (
              <div className="mt-3 border-t border-slate-800 pt-3">
                <label htmlFor="trigger-kind-select" className="block text-xs text-slate-400">
                  Tipo Trigger / Hazard
                </label>
                <select
                  id="trigger-kind-select"
                  value={triggerKind}
                  onChange={(e) => setTriggerKind(e.target.value as ArenaTriggerKind)}
                  className="mt-1 h-9 w-full rounded border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
                >
                  {(Object.keys(TRIGGER_LABELS) as ArenaTriggerKind[]).map((k) => (
                    <option key={k} value={k}>
                      {TRIGGER_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {placeMode === 'camera' && (
              <div className="mt-3 border-t border-slate-800 pt-3">
                <label htmlFor="camera-kind-select" className="block text-xs text-slate-400">
                  Tipo Ancora Camera
                </label>
                <select
                  id="camera-kind-select"
                  value={cameraKind}
                  onChange={(e) => setCameraKind(e.target.value as CameraAnchorKind)}
                  className="mt-1 h-9 w-full rounded border border-slate-700 bg-slate-950 px-2.5 font-mono text-xs text-slate-100"
                >
                  <option value="intro">intro</option>
                  <option value="neutral">neutral</option>
                  <option value="corner">corner</option>
                  <option value="ko">ko</option>
                </select>
              </div>
            )}
          </section>

          {/* Entity Inspector */}
          <section className="glass-panel rounded-lg p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h2 className="text-sm font-semibold text-white">Ispettore Coordinate Godot</h2>
              {selected && selected.type !== 'spawn' && (
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  aria-label="Elimina elemento selezionato"
                  className="inline-flex h-7 items-center gap-1 rounded border border-red-500/40 bg-red-950/40 px-2 text-xs text-red-300 hover:bg-red-900/50"
                >
                  <Trash2 className="h-3 w-3" />
                  Rimuovi
                </button>
              )}
            </div>

            {!selected && (
              <p className="mt-3 text-xs text-slate-400">
                Clicca uno Spawn (P1/P2/Dummy), Prop 3DForge, Trigger o Ancora Camera sulla mappa per modificarne coordinate (X, Y, Z), raggio o proprietà fisiche.
              </p>
            )}

            {selectedSpawn && (
              <div className="mt-3 space-y-3 text-xs">
                <p className="font-semibold text-emerald-300">
                  {selectedSpawn.label} · Clear Radius obbligatorio {arena.spawnClearRadiusMeters}m
                </p>
                <Vec3Editor
                  pos={selectedSpawn.position}
                  onChange={(pos) =>
                    updateArena((a) => ({
                      ...a,
                      spawns: a.spawns.map((s) =>
                        s.id === selectedSpawn.id ? { ...s, position: pos } : s
                      ),
                    }))
                  }
                />
                <div>
                  <label htmlFor="spawn-yaw" className="block text-slate-400">
                    Facing Yaw (deg)
                  </label>
                  <input
                    id="spawn-yaw"
                    type="number"
                    value={selectedSpawn.facingYawDeg}
                    onChange={(e) =>
                      updateArena((a) => ({
                        ...a,
                        spawns: a.spawns.map((s) =>
                          s.id === selectedSpawn.id
                            ? { ...s, facingYawDeg: Number(e.target.value) || 0 }
                            : s
                        ),
                      }))
                    }
                    className="mt-1 h-8 w-24 rounded border border-slate-700 bg-slate-950 px-2 font-mono text-right text-slate-100"
                  />
                </div>
              </div>
            )}

            {selectedProp && (
              <div className="mt-3 space-y-3 text-xs">
                <div>
                  <label htmlFor="prop-name" className="block text-slate-400">
                    Nome Prop
                  </label>
                  <input
                    id="prop-name"
                    type="text"
                    value={selectedProp.name}
                    onChange={(e) =>
                      updateArena((a) => ({
                        ...a,
                        props: a.props.map((p) =>
                          p.id === selectedProp.id ? { ...p, name: e.target.value } : p
                        ),
                      }))
                    }
                    className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2.5 text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="prop-asset" className="block text-slate-400">
                    Asset 3DForge (Nome Mesh)
                  </label>
                  <input
                    id="prop-asset"
                    type="text"
                    value={selectedProp.asset3DForge}
                    onChange={(e) =>
                      updateArena((a) => ({
                        ...a,
                        props: a.props.map((p) =>
                          p.id === selectedProp.id ? { ...p, asset3DForge: e.target.value } : p
                        ),
                      }))
                    }
                    className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2.5 font-mono text-amber-300"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="prop-body" className="block text-slate-400">
                      Corpo Fisico Godot
                    </label>
                    <select
                      id="prop-body"
                      value={selectedProp.bodyType}
                      onChange={(e) =>
                        updateArena((a) => ({
                          ...a,
                          props: a.props.map((p) =>
                            p.id === selectedProp.id
                              ? { ...p, bodyType: e.target.value as PropBodyType }
                              : p
                          ),
                        }))
                      }
                      className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 font-mono text-slate-100"
                    >
                      <option value="RigidBody3D">RigidBody3D</option>
                      <option value="StaticBody3D">StaticBody3D</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="prop-radius" className="block text-slate-400">
                      Raggio Ingombro (m)
                    </label>
                    <input
                      id="prop-radius"
                      type="number"
                      step={0.1}
                      min={0.2}
                      value={selectedProp.radiusMeters}
                      onChange={(e) =>
                        updateArena((a) => ({
                          ...a,
                          props: a.props.map((p) =>
                            p.id === selectedProp.id
                              ? { ...p, radiusMeters: Number(e.target.value) || 0.5 }
                              : p
                          ),
                        }))
                      }
                      className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono tabular-nums text-slate-100"
                    />
                  </div>
                </div>
                <Vec3Editor
                  pos={selectedProp.position}
                  onChange={(pos) =>
                    updateArena((a) => ({
                      ...a,
                      props: a.props.map((p) =>
                        p.id === selectedProp.id ? { ...p, position: pos } : p
                      ),
                    }))
                  }
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={selectedProp.destructible}
                      onChange={(e) =>
                        updateArena((a) => ({
                          ...a,
                          props: a.props.map((p) =>
                            p.id === selectedProp.id
                              ? { ...p, destructible: e.target.checked }
                              : p
                          ),
                        }))
                      }
                      className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-amber-500"
                    />
                    Distruttibile
                  </label>
                  {selectedProp.destructible && (
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="prop-hp" className="text-slate-400">
                        HP Prop
                      </label>
                      <input
                        id="prop-hp"
                        type="number"
                        step={10}
                        value={selectedProp.hp}
                        onChange={(e) =>
                          updateArena((a) => ({
                            ...a,
                            props: a.props.map((p) =>
                              p.id === selectedProp.id
                                ? { ...p, hp: Number(e.target.value) || 0 }
                                : p
                            ),
                          }))
                        }
                        className="h-7 w-16 rounded border border-slate-700 bg-slate-950 px-1.5 text-right font-mono tabular-nums text-slate-100"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {selectedTrigger && (
              <div className="mt-3 space-y-3 text-xs">
                <p className="font-semibold text-orange-300">
                  Trigger: {selectedTrigger.name} ({selectedTrigger.kind})
                </p>
                <Vec3Editor
                  pos={selectedTrigger.position}
                  onChange={(pos) =>
                    updateArena((a) => ({
                      ...a,
                      triggers: a.triggers.map((t) =>
                        t.id === selectedTrigger.id ? { ...t, position: pos } : t
                      ),
                    }))
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="trig-radius" className="block text-slate-400">
                      Raggio Trigger (m)
                    </label>
                    <input
                      id="trig-radius"
                      type="number"
                      step={0.1}
                      value={selectedTrigger.radiusMeters}
                      onChange={(e) =>
                        updateArena((a) => ({
                          ...a,
                          triggers: a.triggers.map((t) =>
                            t.id === selectedTrigger.id
                              ? { ...t, radiusMeters: Number(e.target.value) || 1 }
                              : t
                          ),
                        }))
                      }
                      className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono tabular-nums text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="trig-int" className="block text-slate-400">
                      Intensità / Danno
                    </label>
                    <input
                      id="trig-int"
                      type="number"
                      step={0.1}
                      value={selectedTrigger.intensity}
                      onChange={(e) =>
                        updateArena((a) => ({
                          ...a,
                          triggers: a.triggers.map((t) =>
                            t.id === selectedTrigger.id
                              ? { ...t, intensity: Number(e.target.value) || 0 }
                              : t
                          ),
                        }))
                      }
                      className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono tabular-nums text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}

            {selectedCamera && (
              <div className="mt-3 space-y-3 text-xs">
                <p className="font-semibold text-sky-300">
                  Ancora Camera: {selectedCamera.label} ({selectedCamera.kind})
                </p>
                <Vec3Editor
                  pos={selectedCamera.position}
                  onChange={(pos) =>
                    updateArena((a) => ({
                      ...a,
                      cameraAnchors: a.cameraAnchors.map((c) =>
                        c.id === selectedCamera.id ? { ...c, position: pos } : c
                      ),
                    }))
                  }
                />
                <div>
                  <label htmlFor="cam-fov" className="block text-slate-400">
                    FOV (deg)
                  </label>
                  <input
                    id="cam-fov"
                    type="number"
                    min={25}
                    max={90}
                    value={selectedCamera.fovDeg}
                    onChange={(e) =>
                      updateArena((a) => ({
                        ...a,
                        cameraAnchors: a.cameraAnchors.map((c) =>
                          c.id === selectedCamera.id
                            ? { ...c, fovDeg: Number(e.target.value) || 46 }
                            : c
                        ),
                      }))
                    }
                    className="mt-1 h-8 w-24 rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono tabular-nums text-slate-100"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Automatic Pre-Export Validator */}
          <section className="glass-panel rounded-lg p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h2 className="text-sm font-semibold text-white">Validatore Pre-Export Arena</h2>
              <span
                data-testid="arena-validation-status"
                className={`font-mono text-xs tabular-nums ${
                  errorCount > 0
                    ? 'text-red-400 font-semibold'
                    : warningCount > 0
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {errorCount === 0 && warningCount === 0
                  ? 'CONFORME'
                  : `${errorCount} err · ${warningCount} warn`}
              </span>
            </div>

            {issues.length === 0 ? (
              <div className="mt-3 flex items-start gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Spawn dentro bounds, zona libera 2.4m sgombra da RigidBody3D, minY=0 e kill_plane_y=-2.0 verificati.
                </span>
              </div>
            ) : (
              <ul data-testid="arena-validation-list" className="mt-3 space-y-2 text-xs">
                {issues.map((iss) => (
                  <li
                    key={iss.id}
                    className={`flex items-start gap-2 ${
                      iss.severity === 'error' ? 'text-red-300' : 'text-amber-300'
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{iss.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        {/* Right: Interactive Top-Down Metric SVG Canvas */}
        <section className="glass-panel min-w-0 rounded-lg p-5 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Planimetria Metrica Top-Down — {arena.name}
              </h2>
              <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                Godot 4.8 · +X Destra / -Z Avanti · minY={arena.minY.toFixed(1)}m · kill_plane_y=
                {arena.killPlaneY.toFixed(1)}m · Zona Libera Spawn R={arena.spawnClearRadiusMeters}m
              </p>
            </div>
            <span className="font-mono text-xs text-amber-300 tabular-nums">
              {cursorMeters
                ? `X: ${cursorMeters.x.toFixed(1)}m · Y: 0.0m · Z: ${cursorMeters.z.toFixed(1)}m`
                : 'Muovi cursore sulla mappa'}
            </span>
          </div>

          <div className="mt-4 overflow-hidden rounded-md border border-slate-800 bg-[#0A0E16]">
            <svg
              ref={svgRef}
              data-testid="arena-metric-svg"
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className={`h-[500px] w-full select-none touch-none ${
                placeMode === 'select' ? 'cursor-default' : 'cursor-crosshair'
              }`}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={() => setDragging(null)}
              onPointerLeave={() => setDragging(null)}
              role="img"
              aria-label={`Planimetria metrica 3D arena ${arena.name}`}
            >
              {/* Metric 1m Grid */}
              {Array.from({ length: Math.floor(arena.widthMeters) + 1 }, (_, i) => {
                const mx = -halfW + i;
                const { sx } = worldToSvg(mx, 0);
                const isAxis = Math.abs(mx) < 0.01;
                return (
                  <line
                    key={`gx-${i}`}
                    x1={sx}
                    y1={outerTL.sy}
                    x2={sx}
                    y2={outerTL.sy + arena.depthMeters * scale}
                    stroke={isAxis ? '#334155' : '#162032'}
                    strokeWidth={isAxis ? 1.4 : 0.8}
                  />
                );
              })}
              {Array.from({ length: Math.floor(arena.depthMeters) + 1 }, (_, i) => {
                const mz = -halfD + i;
                const { sy } = worldToSvg(0, mz);
                const isAxis = Math.abs(mz) < 0.01;
                return (
                  <line
                    key={`gz-${i}`}
                    x1={outerTL.sx}
                    y1={sy}
                    x2={outerTL.sx + arena.widthMeters * scale}
                    y2={sy}
                    stroke={isAxis ? '#334155' : '#162032'}
                    strokeWidth={isAxis ? 1.4 : 0.8}
                  />
                );
              })}

              {/* Outer Ring Frame */}
              <rect
                x={outerTL.sx}
                y={outerTL.sy}
                width={arena.widthMeters * scale}
                height={arena.depthMeters * scale}
                fill="none"
                stroke="#475569"
                strokeWidth={2}
              />

              {/* Playable Invisible Wall Perimeter */}
              <rect
                x={innerTL.sx}
                y={innerTL.sy}
                width={playableHalfW * 2 * scale}
                height={playableHalfD * 2 * scale}
                fill="none"
                stroke="#F59E0B"
                strokeOpacity={0.55}
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />

              {/* Axis Directional Labels */}
              <text
                x={centerX}
                y={outerTL.sy - 14}
                textAnchor="middle"
                className="fill-sky-400 font-mono text-[10px] font-semibold"
              >
                ↑ -Z AVANTI (GODOT FORWARD · -{halfD}m)
              </text>
              <text
                x={centerX}
                y={outerTL.sy + arena.depthMeters * scale + 20}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[10px]"
              >
                ↓ +Z RETRO (+{halfD}m)
              </text>
              <text
                x={outerTL.sx + arena.widthMeters * scale + 8}
                y={centerY + 4}
                textAnchor="start"
                className="fill-amber-400 font-mono text-[10px] font-semibold"
              >
                +X
              </text>
              <text
                x={outerTL.sx - 8}
                y={centerY + 4}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px]"
              >
                -X
              </text>

              {/* Triggers / Hazards */}
              {arena.triggers.map((tr) => {
                const { sx, sy } = worldToSvg(tr.position.x, tr.position.z);
                const isSel = selected?.type === 'trigger' && selected.id === tr.id;
                const rPx = Math.max(10, tr.radiusMeters * scale);
                return (
                  <g
                    key={tr.id}
                    onPointerDown={(e) => {
                      if (placeMode !== 'select') return;
                      e.stopPropagation();
                      setSelected({ type: 'trigger', id: tr.id });
                      setDragging({ type: 'trigger', id: tr.id });
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <circle
                      cx={sx}
                      cy={sy}
                      r={rPx}
                      fill="#EA580C"
                      fillOpacity={0.14}
                      stroke={isSel ? '#FFFFFF' : '#F97316'}
                      strokeWidth={isSel ? 2 : 1.3}
                      strokeDasharray="4 3"
                    />
                    <text
                      x={sx}
                      y={sy + 3}
                      textAnchor="middle"
                      className="fill-orange-300 font-mono text-[9px] font-semibold"
                    >
                      {tr.kind}
                    </text>
                  </g>
                );
              })}

              {/* Spawn Mandatory 2.4m Clear Zones + Spawn Markers */}
              {arena.spawns.map((sp) => {
                const { sx, sy } = worldToSvg(sp.position.x, sp.position.z);
                const isSel = selected?.type === 'spawn' && selected.id === sp.id;
                const hasClearZoneViolation = issues.some(
                  (iss) => iss.code === 'PROP_IN_SPAWN_CLEAR_ZONE' && iss.id.endsWith(sp.id)
                );
                const isOob = violatingEntityIds.has(sp.id);
                const clearRadiusPx = arena.spawnClearRadiusMeters * scale;

                return (
                  <g
                    key={sp.id}
                    onPointerDown={(e) => {
                      if (placeMode !== 'select') return;
                      e.stopPropagation();
                      setSelected({ type: 'spawn', id: sp.id });
                      setDragging({ type: 'spawn', id: sp.id });
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <circle
                      cx={sx}
                      cy={sy}
                      r={clearRadiusPx}
                      fill={hasClearZoneViolation || isOob ? '#EF4444' : '#10B981'}
                      fillOpacity={hasClearZoneViolation || isOob ? 0.16 : 0.08}
                      stroke={hasClearZoneViolation || isOob ? '#EF4444' : '#10B981'}
                      strokeOpacity={0.75}
                      strokeWidth={hasClearZoneViolation ? 2 : 1.3}
                      strokeDasharray="5 3"
                    />
                    <text
                      x={sx}
                      y={sy - clearRadiusPx + 12}
                      textAnchor="middle"
                      className={`font-mono text-[8.5px] ${
                        hasClearZoneViolation ? 'fill-red-300 font-semibold' : 'fill-emerald-400/80'
                      }`}
                    >
                      R={arena.spawnClearRadiusMeters}m CLEAR
                    </text>
                    <circle
                      cx={sx}
                      cy={sy}
                      r={13}
                      fill={sp.role === 'P1' ? '#10B981' : sp.role === 'P2' ? '#38BDF8' : '#A855F7'}
                      stroke={isSel ? '#FFFFFF' : '#090C11'}
                      strokeWidth={isSel ? 2.5 : 1.5}
                    />
                    <text
                      x={sx}
                      y={sy + 3.5}
                      textAnchor="middle"
                      className="fill-slate-950 font-mono text-[9px] font-bold"
                    >
                      {sp.role === 'DUMMY' ? 'DMY' : sp.role}
                    </text>
                  </g>
                );
              })}

              {/* 3DForge Props */}
              {arena.props.map((prop) => {
                const { sx, sy } = worldToSvg(prop.position.x, prop.position.z);
                const isSel = selected?.type === 'prop' && selected.id === prop.id;
                const isViolation = violatingEntityIds.has(prop.id);
                const rPx = Math.max(9, prop.radiusMeters * scale);
                return (
                  <g
                    key={prop.id}
                    onPointerDown={(e) => {
                      if (placeMode !== 'select') return;
                      e.stopPropagation();
                      setSelected({ type: 'prop', id: prop.id });
                      setDragging({ type: 'prop', id: prop.id });
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <rect
                      x={sx - rPx}
                      y={sy - rPx}
                      width={rPx * 2}
                      height={rPx * 2}
                      rx={3}
                      fill={
                        isViolation
                          ? '#7F1D1D'
                          : prop.bodyType === 'RigidBody3D'
                            ? '#78350F'
                            : '#1E293B'
                      }
                      fillOpacity={0.85}
                      stroke={
                        isSel
                          ? '#FFFFFF'
                          : isViolation
                            ? '#EF4444'
                            : prop.bodyType === 'RigidBody3D'
                              ? '#F59E0B'
                              : '#94A3B8'
                      }
                      strokeWidth={isSel || isViolation ? 2.2 : 1.3}
                    />
                    <text
                      x={sx}
                      y={sy + 3}
                      textAnchor="middle"
                      className="fill-slate-100 font-mono text-[8px] font-semibold"
                    >
                      {prop.bodyType === 'RigidBody3D' ? 'RB3D' : 'STAT'}
                    </text>
                  </g>
                );
              })}

              {/* Camera Anchors */}
              {arena.cameraAnchors.map((cam) => {
                const { sx, sy } = worldToSvg(cam.position.x, cam.position.z);
                const look = worldToSvg(cam.lookAt.x, cam.lookAt.z);
                const isSel = selected?.type === 'camera' && selected.id === cam.id;
                return (
                  <g
                    key={cam.id}
                    onPointerDown={(e) => {
                      if (placeMode !== 'select') return;
                      e.stopPropagation();
                      setSelected({ type: 'camera', id: cam.id });
                      setDragging({ type: 'camera', id: cam.id });
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <line
                      x1={sx}
                      y1={sy}
                      x2={look.sx}
                      y2={look.sy}
                      stroke="#38BDF8"
                      strokeOpacity={isSel ? 0.8 : 0.25}
                      strokeWidth={1.1}
                      strokeDasharray="3 3"
                    />
                    <polygon
                      points={`${sx},${sy - 8} ${sx + 9},${sy + 6} ${sx - 9},${sy + 6}`}
                      fill="#0EA5E9"
                      stroke={isSel ? '#FFFFFF' : '#082F49'}
                      strokeWidth={isSel ? 2 : 1.2}
                    />
                    <text
                      x={sx}
                      y={sy + 17}
                      textAnchor="middle"
                      className="fill-sky-300 font-mono text-[8.5px]"
                    >
                      cam:{cam.kind}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Legend & Entity Counts */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-400 tabular-nums">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>Spawn {arena.spawns.length} (R=2.4m)</span>
              <span aria-hidden="true">·</span>
              <span data-testid="arena-prop-count">Prop 3DForge {arena.props.length}</span>
              <span aria-hidden="true">·</span>
              <span>Trigger {arena.triggers.length}</span>
              <span aria-hidden="true">·</span>
              <span>Camera {arena.cameraAnchors.length}</span>
            </div>
            <span>RB3D = RigidBody3D · STAT = StaticBody3D · Trascina per riposizionare</span>
          </div>
        </section>
      </div>
    </div>
  );
}

function Vec3Editor({
  pos,
  onChange,
}: {
  pos: { x: number; y: number; z: number };
  onChange: (next: { x: number; y: number; z: number }) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {(['x', 'y', 'z'] as const).map((axis) => (
        <div key={axis}>
          <label className="block font-mono text-[11px] text-slate-400">
            {axis.toUpperCase()} (m)
          </label>
          <input
            type="number"
            step={0.1}
            aria-label={`Coordinata ${axis.toUpperCase()}`}
            value={pos[axis]}
            onChange={(e) =>
              onChange({
                ...pos,
                [axis]: Number(e.target.value),
              })
            }
            className="mt-1 h-8 w-full rounded border border-slate-700 bg-slate-950 px-2 text-right font-mono text-xs tabular-nums text-white"
          />
        </div>
      ))}
    </div>
  );
}
