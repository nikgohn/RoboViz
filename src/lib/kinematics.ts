import * as THREE from 'three';
import type { BaseOrientation, DHLink, JointLimit, WorkspaceLimits } from '@/types/robot';

/**
 * Standard Denavit-Hartenberg transformation matrix:
 * T = Rot_z(theta) * Trans_z(d) * Trans_x(a) * Rot_x(alpha)
 */
export function createDHMatrix(a: number, alphaDeg: number, d: number, thetaDeg: number): THREE.Matrix4 {
  const rotZ = new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(thetaDeg));
  const transZ = new THREE.Matrix4().makeTranslation(0, 0, d);
  const transX = new THREE.Matrix4().makeTranslation(a, 0, 0);
  const rotX = new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(alphaDeg));

  return new THREE.Matrix4()
    .multiply(rotZ)
    .multiply(transZ)
    .multiply(transX)
    .multiply(rotX);
}

/**
 * Base transform mapping robot Z-up coordinates into Three.js Y-up world space.
 * When baseOrientation is (0, 0, 0), robot +Z points along Three.js +Y (up).
 */
export function createBaseWorldMatrix(baseOrientation: BaseOrientation): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(
      THREE.MathUtils.degToRad(baseOrientation.x - 90),
      THREE.MathUtils.degToRad(baseOrientation.y),
      THREE.MathUtils.degToRad(baseOrientation.z),
      'XYZ',
    ),
  );
}

export interface LinkFrame {
  index: number; // 0 = base, 1..n = link frames
  localMatrix: THREE.Matrix4;  // in robot base frame (Z-up)
  worldMatrix: THREE.Matrix4;  // in Three.js world frame
  localPosition: THREE.Vector3;
  worldPosition: THREE.Vector3;
  jointAxisLocal: THREE.Vector3; // Z_{i-1} in robot base frame
  jointAxisWorld: THREE.Vector3; // Z_{i-1} in Three.js world frame
  eulerDeg: { roll: number; pitch: number; yaw: number };
}

export interface ForwardKinematicsResult {
  frames: LinkFrame[];
  endEffectorLocal: THREE.Vector3;
  endEffectorWorld: THREE.Vector3;
  endEffectorEulerDeg: { roll: number; pitch: number; yaw: number };
  finalLocalMatrix: THREE.Matrix4;
}

export function computeForwardKinematics(
  links: DHLink[],
  baseOrientation: BaseOrientation,
): ForwardKinematicsResult {
  const baseWorldMatrix = createBaseWorldMatrix(baseOrientation);
  let localMatrix = new THREE.Matrix4();
  let worldMatrix = baseWorldMatrix.clone();

  const frames: LinkFrame[] = [];

  const baseEuler = new THREE.Euler(
    THREE.MathUtils.degToRad(baseOrientation.x),
    THREE.MathUtils.degToRad(baseOrientation.y),
    THREE.MathUtils.degToRad(baseOrientation.z),
    'XYZ',
  );

  const zWorld0 = new THREE.Vector3();
  worldMatrix.extractBasis(new THREE.Vector3(), new THREE.Vector3(), zWorld0);

  frames.push({
    index: 0,
    localMatrix: localMatrix.clone(),
    worldMatrix: worldMatrix.clone(),
    localPosition: new THREE.Vector3(0, 0, 0),
    worldPosition: new THREE.Vector3().setFromMatrixPosition(worldMatrix),
    jointAxisLocal: new THREE.Vector3(0, 0, 1),
    jointAxisWorld: zWorld0.normalize(),
    eulerDeg: {
      roll: THREE.MathUtils.radToDeg(baseEuler.x),
      pitch: THREE.MathUtils.radToDeg(baseEuler.y),
      yaw: THREE.MathUtils.radToDeg(baseEuler.z),
    },
  });

  for (let i = 0; i < links.length; i++) {
    const link = links[i];
    const totalTheta = link.theta + link.thetaOffset;
    const totalD = link.d + link.dOffset;

    // Z axis of frame i-1 is the axis of motion for joint i
    const axisLocal = new THREE.Vector3();
    localMatrix.extractBasis(new THREE.Vector3(), new THREE.Vector3(), axisLocal);
    const axisWorld = new THREE.Vector3();
    worldMatrix.extractBasis(new THREE.Vector3(), new THREE.Vector3(), axisWorld);

    const dh = createDHMatrix(link.a, link.alpha, totalD, totalTheta);
    localMatrix = localMatrix.clone().multiply(dh);
    worldMatrix = baseWorldMatrix.clone().multiply(localMatrix);

    const euler = new THREE.Euler().setFromRotationMatrix(localMatrix, 'ZYX');

    frames.push({
      index: i + 1,
      localMatrix: localMatrix.clone(),
      worldMatrix: worldMatrix.clone(),
      localPosition: new THREE.Vector3().setFromMatrixPosition(localMatrix),
      worldPosition: new THREE.Vector3().setFromMatrixPosition(worldMatrix),
      jointAxisLocal: axisLocal.normalize(),
      jointAxisWorld: axisWorld.normalize(),
      eulerDeg: {
        roll: THREE.MathUtils.radToDeg(euler.x),
        pitch: THREE.MathUtils.radToDeg(euler.y),
        yaw: THREE.MathUtils.radToDeg(euler.z),
      },
    });
  }

  const last = frames[frames.length - 1];
  return {
    frames,
    endEffectorLocal: last.localPosition.clone(),
    endEffectorWorld: last.worldPosition.clone(),
    endEffectorEulerDeg: last.eulerDeg,
    finalLocalMatrix: last.localMatrix.clone(),
  };
}

export interface VariableJointInfo {
  qIndex: number; // 1-based generalized coordinate index
  linkIndex: number;
  type: 'theta' | 'd';
}

export function getVariableJoints(links: DHLink[]): VariableJointInfo[] {
  const result: VariableJointInfo[] = [];
  let qIndex = 1;
  for (let i = 0; i < links.length; i++) {
    const p = links[i];
    if (!p.thetaIsFixed) {
      result.push({ qIndex, linkIndex: i, type: 'theta' });
      qIndex++;
    }
    if (p.dIsVariable) {
      result.push({ qIndex, linkIndex: i, type: 'd' });
      qIndex++;
    }
  }
  return result;
}

export function getQIndexForLink(
  links: DHLink[],
  linkIndex: number,
  type: 'theta' | 'd',
): number | null {
  const found = getVariableJoints(links).find(
    (v) => v.linkIndex === linkIndex && v.type === type,
  );
  return found ? found.qIndex : null;
}

export function getJointLimits(
  workspaceLimits: WorkspaceLimits,
  qIndex: number | null,
  type: 'theta' | 'd',
): JointLimit {
  if (qIndex !== null && workspaceLimits[qIndex]) {
    return workspaceLimits[qIndex];
  }
  return type === 'theta' ? { min: -180, max: 180 } : { min: -5, max: 5 };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function isFullTurnLimit(limits: JointLimit): boolean {
  return limits.max - limits.min >= 360 - 1e-6;
}

/**
 * Applies revolute joint limits.
 * - For full-turn joints (span >= 360°), wraps modulo 360° into [min, max]
 *   so IK solvers do not stall at an artificial ±180° seam.
 * - For joints with mechanical stops (span < 360°), clamps strictly to [min, max].
 */
export function applyRevoluteLimit(angleDeg: number, limits: JointLimit): number {
  if (isFullTurnLimit(limits)) {
    let wrapped = angleDeg;
    while (wrapped > limits.max) wrapped -= 360;
    while (wrapped < limits.min) wrapped += 360;
    return clamp(wrapped, limits.min, limits.max);
  }
  return clamp(angleDeg, limits.min, limits.max);
}

/**
 * Interpolates a revolute joint angle for trajectory animation:
 * - For full-turn joints (span >= 360°), takes the shortest arc across the seam.
 * - For joints with mechanical stops (span < 360°), interpolates linearly inside
 *   [min, max] so the trajectory never passes through a mechanical hard stop.
 */
export function interpolateJointAngle(
  fromDeg: number,
  toDeg: number,
  t: number,
  limits: JointLimit,
): number {
  if (isFullTurnLimit(limits)) {
    const rawDelta = ((((toDeg - fromDeg + 180) % 360) + 360) % 360) - 180;
    return applyRevoluteLimit(fromDeg + rawDelta * t, limits);
  }
  return clamp(fromDeg + (toDeg - fromDeg) * t, limits.min, limits.max);
}

/**
 * Remaps 1-based qIndex workspace limits from `prevLinks` to `nextLinks`
 * by matching each variable coordinate on (link.id, variableType).
 */
export function remapWorkspaceLimits(
  prevLinks: DHLink[],
  nextLinks: DHLink[],
  prevLimits: WorkspaceLimits,
): WorkspaceLimits {
  const byKey = new Map<string, JointLimit>();
  for (const v of getVariableJoints(prevLinks)) {
    const limit = prevLimits[v.qIndex];
    if (limit) {
      const link = prevLinks[v.linkIndex];
      byKey.set(`${link.id}:${v.type}`, { ...limit });
    }
  }

  const nextLimits: WorkspaceLimits = {};
  for (const v of getVariableJoints(nextLinks)) {
    const link = nextLinks[v.linkIndex];
    const limit = byKey.get(`${link.id}:${v.type}`);
    if (limit) {
      nextLimits[v.qIndex] = limit;
    }
  }

  return nextLimits;
}

export function matrixToRows(m: THREE.Matrix4): number[][] {
  const e = m.elements; // column-major
  return [
    [e[0], e[4], e[8], e[12]],
    [e[1], e[5], e[9], e[13]],
    [e[2], e[6], e[10], e[14]],
    [e[3], e[7], e[11], e[15]],
  ];
}
