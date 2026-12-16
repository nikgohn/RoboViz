export interface DHLink {
  id: string;
  a: number;           // link length (along X)
  alpha: number;       // link twist (degrees, about X)
  dOffset: number;     // fixed link offset (along Z)
  d: number;           // variable link offset (prismatic)
  dIsVariable: boolean;
  thetaOffset: number; // fixed joint angle offset (degrees, about Z)
  theta: number;       // variable joint angle (revolute, degrees)
  thetaIsFixed: boolean;
}

export interface BaseOrientation {
  x: number; // degrees
  y: number; // degrees
  z: number; // degrees
}

export interface JointLimit {
  min: number;
  max: number;
}

export type WorkspaceLimits = Record<number, JointLimit>;

export interface RobotProject {
  id: string;
  name: string;
  updatedAt: number;
  links: DHLink[];
  baseOrientation: BaseOrientation;
  workspaceLimits: WorkspaceLimits;
}

export type IKSolverType = 'dls' | 'ccd';

export interface IKTarget {
  x: number;
  y: number;
  z: number;
}

export interface IKResult {
  converged: boolean;
  links: DHLink[];
  error: number;
  iterations: number;
  solver: IKSolverType;
}

export type AppTab = 'editor' | 'kinematics' | 'analysis' | 'matlab';
export type KinematicsSubTab = 'forward' | 'inverse' | 'workspace';
export type CameraPreset = 'iso' | 'top' | 'front' | 'side';
export type ThemeMode = 'dark' | 'light';
export type Language = 'ru' | 'en';
