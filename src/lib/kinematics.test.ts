import { describe, expect, it } from 'vitest';
import { computeForwardKinematics, createDHMatrix } from './kinematics';
import { solveIK } from './ik';
import { exportLinksToCSV, exportProjectToJSON, parseLinksFromCSV, parseProjectFromJSON } from './io';
import { degToSymbolicRad, generateMatlabCode } from './matlab';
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
