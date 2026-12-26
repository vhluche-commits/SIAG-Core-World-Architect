import type { ArenaLayout, ArenaValidationIssue, CameraAnchorKind, SpawnRole, Vec3Meters } from './slaTypes';

export function distanceXZ(a: Vec3Meters, b: Vec3Meters): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function isFiniteVec3(v: Vec3Meters): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

export function validateArenaLayout(arena: ArenaLayout): ArenaValidationIssue[] {
  const issues: ArenaValidationIssue[] = [];

  if (
    !Number.isFinite(arena.widthMeters) ||
    !Number.isFinite(arena.depthMeters) ||
    arena.widthMeters < 8 ||
    arena.depthMeters < 8
  ) {
    issues.push({
      id: 'bounds-invalid',
      severity: 'error',
      code: 'NAN_COORDINATE',
      message: 'Dimensioni arena non valide (minimo 8m × 8m).',
    });
  }

  if (!Number.isFinite(arena.killPlaneY) || arena.killPlaneY >= arena.minY) {
    issues.push({
      id: 'kill-plane-invalid',
      severity: 'error',
      code: 'INVALID_KILL_PLANE',
      message: `kill_plane_y (${arena.killPlaneY}m) deve essere rigorosamente inferiore a minY (${arena.minY}m).`,
    });
  }

  const playableHalfW = arena.widthMeters / 2 - arena.ringMarginMeters;
  const playableHalfD = arena.depthMeters / 2 - arena.ringMarginMeters;

  // Check mandatory spawns
  const requiredSpawns: SpawnRole[] = ['P1', 'P2', 'DUMMY'];
  for (const role of requiredSpawns) {
    if (!arena.spawns.some((s) => s.role === role)) {
      issues.push({
        id: `missing-spawn-${role}`,
        severity: 'error',
        code: 'MISSING_SPAWN',
        message: `Punto di spawn obbligatorio mancante: ${role}.`,
      });
    }
  }

  // Validate spawns
  for (const sp of arena.spawns) {
    if (!isFiniteVec3(sp.position)) {
      issues.push({
        id: `nan-spawn-${sp.id}`,
        severity: 'error',
        code: 'NAN_COORDINATE',
        entityId: sp.id,
        message: `${sp.label} contiene coordinate NaN o non finite.`,
      });
      continue;
    }

    if (sp.position.y < arena.minY) {
      issues.push({
        id: `miny-spawn-${sp.id}`,
        severity: 'error',
        code: 'BELOW_MIN_Y',
        entityId: sp.id,
        message: `${sp.label} ha quota Y=${sp.position.y}m inferiore a minY=${arena.minY}m.`,
      });
    }

    if (Math.abs(sp.position.x) > playableHalfW || Math.abs(sp.position.z) > playableHalfD) {
      issues.push({
        id: `oob-spawn-${sp.id}`,
        severity: 'error',
        code: 'SPAWN_OUT_OF_BOUNDS',
        entityId: sp.id,
        message: `${sp.label} (${sp.position.x.toFixed(1)}m, ${sp.position.z.toFixed(1)}m) è fuori dal perimetro giocabile (±${playableHalfW.toFixed(1)}m X, ±${playableHalfD.toFixed(1)}m Z).`,
      });
    }
  }

  // Validate props (including mandatory 2.4m clear zone around spawns for RigidBody3D!)
  for (const prop of arena.props) {
    if (!isFiniteVec3(prop.position) || !Number.isFinite(prop.radiusMeters)) {
      issues.push({
        id: `nan-prop-${prop.id}`,
        severity: 'error',
        code: 'NAN_COORDINATE',
        entityId: prop.id,
        message: `Prop "${prop.name}" contiene coordinate o raggio NaN.`,
      });
      continue;
    }

    if (prop.position.y < arena.minY) {
      issues.push({
        id: `miny-prop-${prop.id}`,
        severity: 'error',
        code: 'BELOW_MIN_Y',
        entityId: prop.id,
        message: `Prop "${prop.name}" ha quota Y=${prop.position.y}m inferiore a minY=${arena.minY}m.`,
      });
    }

    for (const sp of arena.spawns) {
      if (!isFiniteVec3(sp.position)) continue;
      const dist = distanceXZ(prop.position, sp.position);
      const minAllowed = arena.spawnClearRadiusMeters + prop.radiusMeters;
      if (dist < minAllowed) {
        issues.push({
          id: `clear-${prop.id}-${sp.id}`,
          severity: prop.bodyType === 'RigidBody3D' ? 'error' : 'warning',
          code: 'PROP_IN_SPAWN_CLEAR_ZONE',
          entityId: prop.id,
          message: `${prop.bodyType} "${prop.name}" invade la zona libera di ${arena.spawnClearRadiusMeters}m di ${sp.label} (distanza ${dist.toFixed(2)}m < ${minAllowed.toFixed(2)}m).`,
        });
      }
    }
  }

  // Validate triggers
  for (const tr of arena.triggers) {
    if (!isFiniteVec3(tr.position) || !Number.isFinite(tr.radiusMeters)) {
      issues.push({
        id: `nan-trig-${tr.id}`,
        severity: 'error',
        code: 'NAN_COORDINATE',
        entityId: tr.id,
        message: `Trigger "${tr.name}" contiene coordinate NaN.`,
      });
      continue;
    }
    if (tr.position.y < arena.minY) {
      issues.push({
        id: `miny-trig-${tr.id}`,
        severity: 'error',
        code: 'BELOW_MIN_Y',
        entityId: tr.id,
        message: `Trigger "${tr.name}" ha quota Y=${tr.position.y}m < minY=${arena.minY}m.`,
      });
    }
  }

  // Validate mandatory camera anchors
  const requiredCams: CameraAnchorKind[] = ['intro', 'neutral', 'corner', 'ko'];
  for (const kind of requiredCams) {
    if (!arena.cameraAnchors.some((c) => c.kind === kind)) {
      issues.push({
        id: `missing-cam-${kind}`,
        severity: 'warning',
        code: 'MISSING_CAMERA_ANCHOR',
        message: `Ancora camera consigliata mancante: "${kind}".`,
      });
    }
  }

  for (const cam of arena.cameraAnchors) {
    if (!isFiniteVec3(cam.position) || !isFiniteVec3(cam.lookAt)) {
      issues.push({
        id: `nan-cam-${cam.id}`,
        severity: 'error',
        code: 'NAN_COORDINATE',
        entityId: cam.id,
        message: `Ancora camera "${cam.label}" contiene coordinate NaN.`,
      });
    }
  }

  return issues;
}
