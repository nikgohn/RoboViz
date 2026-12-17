import { describe, expect, it } from 'vitest';
import {
  computeForwardKinematics,
  createDHMatrix,
  getJointLimits,
  getQIndexForLink,
  interpolateJointAngle,
} from './kinematics';
import { solveIK } from './ik';
import { exportLinksToCSV, exportProjectToJSON, parseLinksFromCSV, parseProjectFromJSON } from './io';
import { degToSymbolicRad, generateMatlabCode } from './matlab';
import { useRobotStore } from '@/store/robot-store';
import { createSafeWebGLRenderer } from '@/components/viewport/RobotViewport';
import type { DHLink, RobotProject } from '@/types/robot';

const sampleLinks: DHLink[] = [
  {
    id: '1',
    a: 0,
    alpha: 90,
    dOffset: 1,
    d: 0,
    dIsVariable: false,
    thetaOffset: 0,
    theta: 0,
    thetaIsFixed: false,
  },
  {
    id: '2',
    a: 1.5,
    alpha: 0,
    dOffset: 0,
    d: 0,
    dIsVariable: false,
    thetaOffset: 0,
    theta: 0,
    thetaIsFixed: false,
  },
  {
    id: '3',
    a: 1.0,
    alpha: 0,
    dOffset: 0,
    d: 0,
    dIsVariable: false,
    thetaOffset: 0,
    theta: 0,
    thetaIsFixed: false,
  },
];

describe('Kinematics & DH', () => {
  it('computes identity DH matrix for zero params', () => {
    const m = createDHMatrix(0, 0, 0, 0);
    expect(m.elements[0]).toBeCloseTo(1, 6);
    expect(m.elements[5]).toBeCloseTo(1, 6);
    expect(m.elements[10]).toBeCloseTo(1, 6);
    expect(m.elements[15]).toBeCloseTo(1, 6);
  });

  it('computes expected FK for 3-DOF manipulator at zero angles', () => {
    const fk = computeForwardKinematics(sampleLinks, { x: 0, y: 0, z: 0 });
    expect(fk.endEffectorLocal.x).toBeCloseTo(2.5, 4);
    expect(fk.endEffectorLocal.y).toBeCloseTo(0, 4);
    expect(fk.endEffectorLocal.z).toBeCloseTo(1.0, 4);
  });
});

describe('Inverse Kinematics solvers', () => {
  const target = { x: 1.2, y: 0.9, z: 1.5 };

  it('converges with DLS Jacobian solver', () => {
    const res = solveIK(sampleLinks, { x: 0, y: 0, z: 0 }, target, {}, {
      solver: 'dls',
      tolerance: 0.01,
    });
    expect(res.converged).toBe(true);
    expect(res.error).toBeLessThan(0.02);
  });

  it('converges with CCD solver', () => {
    const res = solveIK(sampleLinks, { x: 0, y: 0, z: 0 }, target, {}, {
      solver: 'ccd',
      tolerance: 0.02,
    });
    expect(res.converged).toBe(true);
    expect(res.error).toBeLessThan(0.05);
  });
});

describe('I/O & MATLAB', () => {
  it('round-trips CSV with base orientation', () => {
    const csv = exportLinksToCSV(sampleLinks, { x: 15, y: 30, z: -45 }, true);
    const parsed = parseLinksFromCSV(csv);
    expect(parsed.baseOrientation).toEqual({ x: 15, y: 30, z: -45 });
    expect(parsed.links).toHaveLength(3);
    expect(parsed.links[1].a).toBeCloseTo(1.5, 5);
  });

  it('round-trips JSON project', () => {
    const project: RobotProject = {
      id: 'p1',
      name: 'Test Arm',
      updatedAt: 0,
      links: sampleLinks,
      baseOrientation: { x: 0, y: 0, z: 90 },
      workspaceLimits: { 1: { min: -90, max: 90 } },
    };
    const json = exportProjectToJSON(project);
    const parsed = parseProjectFromJSON(json);
    expect(parsed.name).toBe('Test Arm');
    expect(parsed.links).toHaveLength(3);
    expect(parsed.workspaceLimits[1]).toEqual({ min: -90, max: 90 });
  });

  it('formats symbolic radians and generates MATLAB SerialLink script', () => {
    expect(degToSymbolicRad(90)).toBe('pi/2');
    expect(degToSymbolicRad(-180)).toBe('-pi');

    const code = generateMatlabCode(sampleLinks, { x: 90, y: 0, z: 0 }, {}, {
      robotName: 'TestBot',
      useNonStandardBase: true,
      baseAnglesInDegrees: false,
      useComplexSliders: false,
      labels: {
        controlTitle: 'Control',
        globalPoseTitle: 'Global',
        localPoseTitle: 'Local',
        jointControlTitle: 'Joints',
        poseX: 'X:',
        poseY: 'Y:',
        poseZ: 'Z:',
        poseRoll: 'Roll:',
        posePitch: 'Pitch:',
        poseYaw: 'Yaw:',
      },
    });
    expect(code).toContain("SerialLink([L1 L2 L3], 'name', 'TestBot')");
    expect(code).toContain('robot.base = trotx(pi/2);');
  });
});

describe('Regression: review findings (389a37d)', () => {
  const makeLink = (overrides: Partial<DHLink> & { id: string }): DHLink => ({
    a: 0,
    alpha: 0,
    dOffset: 0,
    d: 0,
    dIsVariable: false,
    thetaOffset: 0,
    theta: 0,
    thetaIsFixed: false,
    ...overrides,
  });

  it('keeps workspace limits bound to link id and variable type on reorder, delete, and fix', () => {
    const store = useRobotStore.getState();
    const linkA = makeLink({ id: 'link-a', a: 1, thetaIsFixed: false, dIsVariable: false });
    const linkB = makeLink({ id: 'link-b', a: 0, thetaIsFixed: true, dIsVariable: true });

    store.importProjectData({
      name: 'Limits Test',
      links: [linkA, linkB],
      baseOrientation: { x: 0, y: 0, z: 0 },
      workspaceLimits: {},
      asNewProject: true,
    });

    // Set q1 (link A, revolute) limits to [-90, 90]
    useRobotStore.getState().setWorkspaceLimit(1, -90, 90);

    // Move B to index 0 -> B is now q1 (prismatic), A is now q2 (revolute)
    useRobotStore.getState().moveLink(1, 0);

    let active = useRobotStore
      .getState()
      .projects.find((p) => p.id === useRobotStore.getState().activeProjectId)!;
    expect(active.links[0].id).toBe('link-b');
    expect(active.links[1].id).toBe('link-a');

    const qB = getQIndexForLink(active.links, 0, 'd');
    const qA = getQIndexForLink(active.links, 1, 'theta');
    expect(qB).toBe(1);
    expect(qA).toBe(2);
    expect(getJointLimits(active.workspaceLimits, qB, 'd')).toEqual({ min: -5, max: 5 });
    expect(getJointLimits(active.workspaceLimits, qA, 'theta')).toEqual({ min: -90, max: 90 });

    // Give B custom prismatic limits [-2, 3], then delete B -> A becomes q1 and keeps [-90, 90]
    useRobotStore.getState().setWorkspaceLimit(1, -2, 3);
    useRobotStore.getState().removeLink(0);

    active = useRobotStore
      .getState()
      .projects.find((p) => p.id === useRobotStore.getState().activeProjectId)!;
    expect(active.links).toHaveLength(1);
    expect(getJointLimits(active.workspaceLimits, 1, 'theta')).toEqual({ min: -90, max: 90 });

    // Fix link A and add prismatic link B -> B becomes q1 and must NOT inherit A's [-90, 90]
    useRobotStore.getState().importProjectData({
      name: 'Fix Test',
      links: [linkA, linkB],
      baseOrientation: { x: 0, y: 0, z: 0 },
      workspaceLimits: { 1: { min: -90, max: 90 }, 2: { min: -2, max: 3 } },
      asNewProject: false,
    });
    useRobotStore.getState().updateLink(0, { thetaIsFixed: true });

    active = useRobotStore
      .getState()
      .projects.find((p) => p.id === useRobotStore.getState().activeProjectId)!;
    expect(getJointLimits(active.workspaceLimits, 1, 'd')).toEqual({ min: -2, max: 3 });

    // Switching link A from revolute to prismatic must NOT carry theta limits to d
    useRobotStore.getState().importProjectData({
      name: 'Type Switch Test',
      links: [linkA],
      baseOrientation: { x: 0, y: 0, z: 0 },
      workspaceLimits: { 1: { min: -90, max: 90 } },
      asNewProject: false,
    });
    useRobotStore.getState().updateLink(0, { thetaIsFixed: true, dIsVariable: true });

    active = useRobotStore
      .getState()
      .projects.find((p) => p.id === useRobotStore.getState().activeProjectId)!;
    expect(getJointLimits(active.workspaceLimits, 1, 'd')).toEqual({ min: -5, max: 5 });
  });

  it('solves across the +/-180 deg seam for full-turn revolute joints in both DLS and CCD', () => {
    const singleLink: DHLink[] = [makeLink({ id: 'l1', a: 1, theta: 170 })];
    const target = { x: -0.984807753, y: -0.173648178, z: 0 };
    const fullTurnLimits = { 1: { min: -180, max: 180 } };

    for (const solver of ['dls', 'ccd'] as const) {
      const res = solveIK(singleLink, { x: 0, y: 0, z: 0 }, target, fullTurnLimits, {
        solver,
        tolerance: 0.01,
      });
      expect(res.converged, `${solver} should converge across 180 deg seam`).toBe(true);
      expect(res.error, `${solver} error`).toBeLessThan(0.01);
      expect(res.links[0].theta, `${solver} theta`).toBeCloseTo(-170, 0);
    }

    // Full-turn shifted range [0, 360]: 350 deg -> +10 deg
    const shiftedLink: DHLink[] = [makeLink({ id: 'l1', a: 1, theta: 350 })];
    const target10 = { x: Math.cos((10 * Math.PI) / 180), y: Math.sin((10 * Math.PI) / 180), z: 0 };
    for (const solver of ['dls', 'ccd'] as const) {
      const res = solveIK(shiftedLink, { x: 0, y: 0, z: 0 }, target10, { 1: { min: 0, max: 360 } }, {
        solver,
        tolerance: 0.01,
      });
      expect(res.converged, `${solver} should wrap across 0/360 seam`).toBe(true);
      expect(res.links[0].theta, `${solver} wrapped theta`).toBeCloseTo(10, 0);
    }
  });

  it('prevents crossing mechanical hard stops during trajectory interpolation', () => {
    const fullTurn = { min: -180, max: 180 };
    const mechStop = { min: -175, max: 175 };

    // Full-turn joint takes the short +20 deg arc across +/-180 deg
    const midFull = interpolateJointAngle(170, -170, 0.5, fullTurn);
    expect(Math.abs(midFull)).toBeCloseTo(180, 4);

    // Mechanical stop joint NEVER crosses the stop between 175 and -175 (goes through 0 deg)
    for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      const angle = interpolateJointAngle(170, -170, t, mechStop);
      expect(angle).toBeGreaterThanOrEqual(mechStop.min);
      expect(angle).toBeLessThanOrEqual(mechStop.max);
    }
    expect(interpolateJointAngle(170, -170, 0.5, mechStop)).toBeCloseTo(0, 4);
  });

  it('preserves workspace limits compatibility when importing saved JSON projects', () => {
    const saved: RobotProject = {
      id: 'legacy-proj',
      name: 'Saved Arm',
      updatedAt: 1000,
      links: [
        makeLink({ id: 'a', a: 1, thetaIsFixed: false }),
        makeLink({ id: 'b', a: 0, thetaIsFixed: true, dIsVariable: true }),
      ],
      baseOrientation: { x: 0, y: 0, z: 0 },
      workspaceLimits: { 1: { min: -90, max: 90 }, 2: { min: -1, max: 2 } },
    };
    const parsed = parseProjectFromJSON(exportProjectToJSON(saved));
    useRobotStore.getState().importProjectData({ ...parsed, asNewProject: true });
    useRobotStore.getState().moveLink(1, 0);

    const active = useRobotStore
      .getState()
      .projects.find((p) => p.id === useRobotStore.getState().activeProjectId)!;
    expect(getJointLimits(active.workspaceLimits, 1, 'd')).toEqual({ min: -1, max: 2 });
    expect(getJointLimits(active.workspaceLimits, 2, 'theta')).toEqual({ min: -90, max: 90 });
  });

  it('respects exact tolerance without 2x inflation in both DLS and CCD', () => {
    const singleLink: DHLink[] = [makeLink({ id: 'l1', a: 1, theta: 0 })];

    for (const solver of ['dls', 'ccd'] as const) {
      const tooFar = solveIK(singleLink, { x: 0, y: 0, z: 0 }, { x: 1.015, y: 0, z: 0 }, {}, {
        solver,
        tolerance: 0.01,
      });
      expect(tooFar.error).toBeCloseTo(0.015, 4);
      expect(tooFar.converged, `${solver} must NOT report converged when error=0.015 > tol=0.01`).toBe(
        false,
      );

      const exactBoundary = solveIK(
        singleLink,
        { x: 0, y: 0, z: 0 },
        { x: 1.01, y: 0, z: 0 },
        {},
        { solver, tolerance: 0.01 },
      );
      expect(exactBoundary.error).toBeCloseTo(0.01, 5);
      expect(
        exactBoundary.converged,
        `${solver} should report converged when error equals tolerance`,
      ).toBe(true);
    }
  });

  it('falls back cleanly and never throws when WebGL context creation fails', () => {
    const calls: unknown[] = [];
    const mockRenderer = { mock: true } as unknown as import('three').WebGLRenderer;

    // 1. Fails on high-performance MSAA, succeeds on software-friendly fallback
    const recovered = createSafeWebGLRenderer((opts) => {
      calls.push(opts);
      if (opts.antialias) {
        throw new Error('THREE.WebGLRenderer: Error creating WebGL context.');
      }
      return mockRenderer;
    });
    expect(recovered).toBe(mockRenderer);
    expect(calls).toHaveLength(2);

    // 2. Fails on all attempts -> returns null instead of crashing the app
    const unavailable = createSafeWebGLRenderer(() => {
      throw new Error('THREE.WebGLRenderer: Error creating WebGL context.');
    });
    expect(unavailable).toBeNull();
  });
});
