import * as THREE from 'three';
import type {
  BaseOrientation,
  DHLink,
  IKResult,
  IKSolverType,
  IKTarget,
  WorkspaceLimits,
} from '@/types/robot';
import {
  applyRevoluteLimit,
  clamp,
  computeForwardKinematics,
  getJointLimits,
  getVariableJoints,
} from './kinematics';

const TOLERANCE_EPS = 1e-12;

function cloneLinks(links: DHLink[]): DHLink[] {
  return links.map((l) => ({ ...l }));
}

/**
 * Solves a 3x3 linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solve3x3(A: number[][], b: number[]): number[] | null {
  const M = [
    [A[0][0], A[0][1], A[0][2], b[0]],
    [A[1][0], A[1][1], A[1][2], b[1]],
    [A[2][0], A[2][1], A[2][2], b[2]],
  ];

  for (let col = 0; col < 3; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < 3; row++) {
      if (Math.abs(M[row][col]) > maxVal) {
        maxVal = Math.abs(M[row][col]);
        pivotRow = row;
      }
    }
    if (maxVal < 1e-12) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j < 4; j++) M[col][j] /= pivot;

    for (let row = 0; row < 3; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j < 4; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return [M[0][3], M[1][3], M[2][3]];
}

/**
 * Damped Least Squares (Levenberg-Marquardt) Inverse Kinematics solver
 * in the robot base coordinate frame (Z-up).
 */
function solveDLS(
  initialLinks: DHLink[],
  baseOrientation: BaseOrientation,
  targetLocal: THREE.Vector3,
  workspaceLimits: WorkspaceLimits,
  maxIterations: number,
  tolerance: number,
): IKResult {
  const current = cloneLinks(initialLinks);
  const vars = getVariableJoints(current);

  if (vars.length === 0) {
    const fk = computeForwardKinematics(current, baseOrientation);
    const err = fk.endEffectorLocal.distanceTo(targetLocal);
    return {
      converged: err <= tolerance + TOLERANCE_EPS,
      links: current,
      error: err,
      iterations: 0,
      solver: 'dls',
    };
  }

  let lambda = 0.15;
  let lastError = Infinity;
  let iter = 0;

  for (iter = 0; iter < maxIterations; iter++) {
    const fk = computeForwardKinematics(current, baseOrientation);
    const ee = fk.endEffectorLocal;
    const errorVec = new THREE.Vector3().subVectors(targetLocal, ee);
    const dist = errorVec.length();
    lastError = dist;

    if (dist <= tolerance + TOLERANCE_EPS) {
      return {
        converged: true,
        links: current,
        error: dist,
        iterations: iter,
        solver: 'dls',
      };
    }

    // Clamp step size for stability when target is far
    const maxStep = 0.5;
    const stepVec = dist > maxStep ? errorVec.clone().multiplyScalar(maxStep / dist) : errorVec;

    // Build 3 x N geometric position Jacobian J
    const n = vars.length;
    const Jx: number[] = new Array(n);
    const Jy: number[] = new Array(n);
    const Jz: number[] = new Array(n);

    for (let j = 0; j < n; j++) {
      const v = vars[j];
      const jointPos = fk.frames[v.linkIndex].localPosition;
      const jointAxis = fk.frames[v.linkIndex + 1].jointAxisLocal;

      if (v.type === 'd') {
        // Prismatic: dp/dd = z_{i-1}
        Jx[j] = jointAxis.x;
        Jy[j] = jointAxis.y;
        Jz[j] = jointAxis.z;
      } else {
        // Revolute: dp/dtheta(rad) = z_{i-1} x (p_ee - p_{i-1})
        const r = new THREE.Vector3().subVectors(ee, jointPos);
        const col = new THREE.Vector3().crossVectors(jointAxis, r);
        Jx[j] = col.x;
        Jy[j] = col.y;
        Jz[j] = col.z;
      }
    }

    // Compute A = J * J^T + lambda^2 * I (3x3)
    const A = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const rows = [Jx, Jy, Jz];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = 0; k < n; k++) {
          sum += rows[r][k] * rows[c][k];
        }
        if (r === c) sum += lambda * lambda;
        A[r][c] = sum;
      }
    }

    const y = solve3x3(A, [stepVec.x, stepVec.y, stepVec.z]);
    if (!y) {
      lambda = Math.min(lambda * 2, 2.0);
      continue;
    }

    // dq = J^T * y
    const candidate = cloneLinks(current);
    for (let j = 0; j < n; j++) {
      const v = vars[j];
      const dq = Jx[j] * y[0] + Jy[j] * y[1] + Jz[j] * y[2];
      const limits = getJointLimits(workspaceLimits, v.qIndex, v.type);

      if (v.type === 'd') {
        candidate[v.linkIndex].d = clamp(candidate[v.linkIndex].d + dq, limits.min, limits.max);
      } else {
        const deltaDeg = THREE.MathUtils.radToDeg(dq);
        const clampedDelta = clamp(deltaDeg, -25, 25);
        candidate[v.linkIndex].theta = applyRevoluteLimit(
          candidate[v.linkIndex].theta + clampedDelta,
          limits,
        );
      }
    }

    const nextFk = computeForwardKinematics(candidate, baseOrientation);
    const nextDist = nextFk.endEffectorLocal.distanceTo(targetLocal);

    if (nextDist < dist) {
      for (let i = 0; i < current.length; i++) {
        current[i].d = candidate[i].d;
        current[i].theta = candidate[i].theta;
      }
      lastError = nextDist;
      lambda = Math.max(lambda * 0.7, 0.01);
    } else {
      lambda = Math.min(lambda * 2.0, 4.0);
    }
  }

  return {
    converged: lastError <= tolerance + TOLERANCE_EPS,
    links: current,
    error: lastError,
    iterations: iter,
    solver: 'dls',
  };
}

/**
 * Cyclic Coordinate Descent (CCD) Inverse Kinematics solver
 * in the robot base coordinate frame (Z-up).
 */
function solveCCD(
  initialLinks: DHLink[],
  baseOrientation: BaseOrientation,
  targetLocal: THREE.Vector3,
  workspaceLimits: WorkspaceLimits,
  maxIterations: number,
  tolerance: number,
): IKResult {
  const current = cloneLinks(initialLinks);
  const vars = getVariableJoints(current);

  if (vars.length === 0) {
    const fk = computeForwardKinematics(current, baseOrientation);
    const err = fk.endEffectorLocal.distanceTo(targetLocal);
    return {
      converged: err <= tolerance + TOLERANCE_EPS,
      links: current,
      error: err,
      iterations: 0,
      solver: 'ccd',
    };
  }

  let iter = 0;
  let lastError = Infinity;

  for (iter = 0; iter < maxIterations; iter++) {
    const fkStart = computeForwardKinematics(current, baseOrientation);
    lastError = fkStart.endEffectorLocal.distanceTo(targetLocal);
    if (lastError <= tolerance + TOLERANCE_EPS) {
      return {
        converged: true,
        links: current,
        error: lastError,
        iterations: iter,
        solver: 'ccd',
      };
    }

    for (let j = vars.length - 1; j >= 0; j--) {
      const fk = computeForwardKinematics(current, baseOrientation);
      const v = vars[j];
      const jointPos = fk.frames[v.linkIndex].localPosition;
      const jointAxis = fk.frames[v.linkIndex + 1].jointAxisLocal;
      const ee = fk.endEffectorLocal;

      const toEE = new THREE.Vector3().subVectors(ee, jointPos);
      const toTarget = new THREE.Vector3().subVectors(targetLocal, jointPos);
      const limits = getJointLimits(workspaceLimits, v.qIndex, v.type);

      if (v.type === 'd') {
        const projection = toTarget.dot(jointAxis) - toEE.dot(jointAxis);
        current[v.linkIndex].d = clamp(
          current[v.linkIndex].d + projection,
          limits.min,
          limits.max,
        );
      } else {
        const pEE = toEE.clone().projectOnPlane(jointAxis);
        const pTarget = toTarget.clone().projectOnPlane(jointAxis);
        if (pEE.lengthSq() < 1e-10 || pTarget.lengthSq() < 1e-10) continue;

        pEE.normalize();
        pTarget.normalize();

        let angle = pEE.angleTo(pTarget);
        const cross = new THREE.Vector3().crossVectors(pEE, pTarget);
        if (jointAxis.dot(cross) < 0) angle = -angle;

        current[v.linkIndex].theta = applyRevoluteLimit(
          current[v.linkIndex].theta + THREE.MathUtils.radToDeg(angle),
          limits,
        );
      }
    }
  }

  const finalFk = computeForwardKinematics(current, baseOrientation);
  lastError = finalFk.endEffectorLocal.distanceTo(targetLocal);

  return {
    converged: lastError <= tolerance + TOLERANCE_EPS,
    links: current,
    error: lastError,
    iterations: iter,
    solver: 'ccd',
  };
}

export function solveIK(
  links: DHLink[],
  baseOrientation: BaseOrientation,
  target: IKTarget,
  workspaceLimits: WorkspaceLimits,
  options: {
    solver?: IKSolverType;
    iterations?: number;
    tolerance?: number;
  } = {},
): IKResult {
  const solver = options.solver ?? 'dls';
  const iterations = options.iterations ?? (solver === 'dls' ? 120 : 60);
  const tolerance = options.tolerance ?? 0.01;
  const targetVec = new THREE.Vector3(target.x, target.y, target.z);

  if (solver === 'ccd') {
    return solveCCD(links, baseOrientation, targetVec, workspaceLimits, iterations, tolerance);
  }
  return solveDLS(links, baseOrientation, targetVec, workspaceLimits, iterations, tolerance);
}
