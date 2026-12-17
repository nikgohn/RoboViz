import { create } from 'zustand';
import type {
  AppTab,
  BaseOrientation,
  CameraPreset,
  DHLink,
  IKSolverType,
  IKTarget,
  KinematicsSubTab,
  Language,
  RobotProject,
  ThemeMode,
  WorkspaceLimits,
} from '@/types/robot';
import { createId } from '@/lib/io';
import { remapWorkspaceLimits } from '@/lib/kinematics';

const PROJECTS_STORAGE_KEY = 'roboviz-projects-v2';
const ACTIVE_PROJECT_KEY = 'roboviz-active-project-v2';
const THEME_STORAGE_KEY = 'roboviz-theme';
const LANG_STORAGE_KEY = 'roboviz-language';

// Legacy v1 storage keys for seamless migration
const LEGACY_PARAMS_KEY = 'robot-dh-params';
const LEGACY_ORIENTATION_KEY = 'robot-base-orientation';
const LEGACY_LIMITS_KEY = 'robot-workspace-limits';

export function createDefaultLinks(): DHLink[] {
  return [
    {
      id: createId(),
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
      id: createId(),
      a: 1.5,
      alpha: 0,
      dOffset: 0,
      d: 0,
      dIsVariable: false,
      thetaOffset: 0,
      theta: 20,
      thetaIsFixed: false,
    },
    {
      id: createId(),
      a: 1.1,
      alpha: 0,
      dOffset: 0,
      d: 0,
      dIsVariable: false,
      thetaOffset: 0,
      theta: -35,
      thetaIsFixed: false,
    },
  ];
}

function createDefaultProject(name = 'Manipulator 3-DOF'): RobotProject {
  return {
    id: createId(),
    name,
    updatedAt: Date.now(),
    links: createDefaultLinks(),
    baseOrientation: { x: 0, y: 0, z: 0 },
    workspaceLimits: {},
  };
}

function loadInitialProjects(): { projects: RobotProject[]; activeId: string } {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RobotProject[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const storedActive = localStorage.getItem(ACTIVE_PROJECT_KEY);
        const activeId = parsed.some((p) => p.id === storedActive)
          ? (storedActive as string)
          : parsed[0].id;
        return { projects: parsed, activeId };
      }
    }

    // Attempt migration from RoboViz v1
    const legacyParamsRaw = localStorage.getItem(LEGACY_PARAMS_KEY);
    if (legacyParamsRaw) {
      const legacyParams = JSON.parse(legacyParamsRaw) as Array<Partial<DHLink>>;
      const legacyOrientationRaw = localStorage.getItem(LEGACY_ORIENTATION_KEY);
      const legacyLimitsRaw = localStorage.getItem(LEGACY_LIMITS_KEY);

      const migrated: RobotProject = {
        id: createId(),
        name: 'Migrated Robot',
        updatedAt: Date.now(),
        links: legacyParams.map((l) => ({
          id: l.id || createId(),
          a: Number(l.a) || 0,
          alpha: Number(l.alpha) || 0,
          dOffset: Number(l.dOffset) || 0,
          d: Number(l.d) || 0,
          dIsVariable: Boolean(l.dIsVariable),
          thetaOffset: Number(l.thetaOffset) || 0,
          theta: Number(l.theta) || 0,
          thetaIsFixed: Boolean(l.thetaIsFixed),
        })),
        baseOrientation: legacyOrientationRaw
          ? JSON.parse(legacyOrientationRaw)
          : { x: 0, y: 0, z: 0 },
        workspaceLimits: legacyLimitsRaw ? JSON.parse(legacyLimitsRaw) : {},
      };
      return { projects: [migrated], activeId: migrated.id };
    }
  } catch {
    // ignore storage errors
  }

  const def = createDefaultProject();
  return { projects: [def], activeId: def.id };
}

function loadInitialTheme(): ThemeMode {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    if (t === 'light' || t === 'dark') return t;
  } catch {
    // ignore
  }
  return 'dark';
}

function loadInitialLanguage(): Language {
  try {
    const l = localStorage.getItem(LANG_STORAGE_KEY);
    if (l === 'ru' || l === 'en') return l;
  } catch {
    // ignore
  }
  return 'ru';
}

function persistProjects(projects: RobotProject[], activeId: string) {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    localStorage.setItem(ACTIVE_PROJECT_KEY, activeId);
  } catch {
    // ignore quota errors
  }
}

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface RobotStoreState {
  projects: RobotProject[];
  activeProjectId: string;

  // Navigation & UI
  activeTab: AppTab;
  kinematicsSubTab: KinematicsSubTab;
  theme: ThemeMode;
  language: Language;

  // Viewport controls
  showAxes: boolean;
  showLinkCoordinates: boolean;
  showTrajectory: boolean;
  trajectoryPoints: [number, number, number][];
  cameraCommand: { preset: CameraPreset; seq: number } | null;
  highlightedLinkIndex: number | null;

  // IK state
  ikTarget: IKTarget;
  ikTargetVisible: boolean;
  ikSolver: IKSolverType;

  // Toast
  toast: ToastNotice | null;

  // Actions — Projects
  setActiveProject: (id: string) => void;
  createProject: (name?: string) => void;
  duplicateActiveProject: () => void;
  renameActiveProject: (name: string) => void;
  deleteProject: (id: string) => void;
  importProjectData: (data: {
    name?: string;
    links: DHLink[];
    baseOrientation: BaseOrientation;
    workspaceLimits?: WorkspaceLimits;
    asNewProject?: boolean;
  }) => void;

  // Actions — Links & Kinematics
  addLink: () => void;
  updateLink: (index: number, patch: Partial<DHLink>) => void;
  setLinks: (links: DHLink[]) => void;
  removeLink: (index: number) => void;
  moveLink: (fromIndex: number, toIndex: number) => void;
  resetAllJoints: () => void;
  setBaseOrientation: (orientation: BaseOrientation) => void;
  setWorkspaceLimit: (qIndex: number, min: number, max: number) => void;

  // Actions — UI & Viewport
  setActiveTab: (tab: AppTab) => void;
  setKinematicsSubTab: (sub: KinematicsSubTab) => void;
  toggleTheme: () => void;
  setLanguage: (lang: Language) => void;
  setShowAxes: (v: boolean) => void;
  setShowLinkCoordinates: (v: boolean) => void;
  setShowTrajectory: (v: boolean) => void;
  appendTrajectoryPoint: (pt: [number, number, number]) => void;
  clearTrajectory: () => void;
  requestCameraPreset: (preset: CameraPreset) => void;
  setHighlightedLinkIndex: (index: number | null) => void;

  // Actions — IK
  setIkTarget: (target: IKTarget) => void;
  setIkTargetVisible: (visible: boolean) => void;
  setIkSolver: (solver: IKSolverType) => void;

  // Actions — Toast
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  clearToast: () => void;
}

const initial = loadInitialProjects();

function updateActiveProject(
  state: RobotStoreState,
  updater: (project: RobotProject) => RobotProject,
): Partial<RobotStoreState> {
  const projects = state.projects.map((p) =>
    p.id === state.activeProjectId ? { ...updater(p), updatedAt: Date.now() } : p,
  );
  persistProjects(projects, state.activeProjectId);
  return { projects };
}

export const useRobotStore = create<RobotStoreState>((set) => ({
  projects: initial.projects,
  activeProjectId: initial.activeId,

  activeTab: 'editor',
  kinematicsSubTab: 'forward',
  theme: loadInitialTheme(),
  language: loadInitialLanguage(),

  showAxes: true,
  showLinkCoordinates: false,
  showTrajectory: true,
  trajectoryPoints: [],
  cameraCommand: null,
  highlightedLinkIndex: null,

  ikTarget: { x: 1.5, y: 0.5, z: 1.4 },
  ikTargetVisible: false,
  ikSolver: 'dls',

  toast: null,

  setActiveProject: (id) =>
    set((state) => {
      if (!state.projects.some((p) => p.id === id)) return state;
      persistProjects(state.projects, id);
      return { activeProjectId: id, trajectoryPoints: [] };
    }),

  createProject: (name) =>
    set((state) => {
      const next = createDefaultProject(
        name?.trim() || `Robot ${state.projects.length + 1}`,
      );
      const projects = [...state.projects, next];
      persistProjects(projects, next.id);
      return { projects, activeProjectId: next.id, trajectoryPoints: [] };
    }),

  duplicateActiveProject: () =>
    set((state) => {
      const current = state.projects.find((p) => p.id === state.activeProjectId);
      if (!current) return state;
      const copy: RobotProject = {
        ...current,
        id: createId(),
        name: `${current.name} (Copy)`,
        updatedAt: Date.now(),
        links: current.links.map((l) => ({ ...l, id: createId() })),
        baseOrientation: { ...current.baseOrientation },
        workspaceLimits: { ...current.workspaceLimits },
      };
      const projects = [...state.projects, copy];
      persistProjects(projects, copy.id);
      return { projects, activeProjectId: copy.id, trajectoryPoints: [] };
    }),

  renameActiveProject: (name) =>
    set((state) => {
      const trimmed = name.trim();
      if (!trimmed) return state;
      return updateActiveProject(state, (p) => ({ ...p, name: trimmed }));
    }),

  deleteProject: (id) =>
    set((state) => {
      if (state.projects.length <= 1) return state;
      const projects = state.projects.filter((p) => p.id !== id);
      const activeProjectId =
        state.activeProjectId === id ? projects[0].id : state.activeProjectId;
      persistProjects(projects, activeProjectId);
      return { projects, activeProjectId, trajectoryPoints: [] };
    }),

  importProjectData: (data) =>
    set((state) => {
      if (data.asNewProject) {
        const created: RobotProject = {
          id: createId(),
          name: data.name || `Imported ${state.projects.length + 1}`,
          updatedAt: Date.now(),
          links: data.links,
          baseOrientation: data.baseOrientation,
          workspaceLimits: data.workspaceLimits ?? {},
        };
        const projects = [...state.projects, created];
        persistProjects(projects, created.id);
        return { projects, activeProjectId: created.id, trajectoryPoints: [] };
      }

      return {
        ...updateActiveProject(state, (p) => ({
          ...p,
          name: data.name ?? p.name,
          links: data.links,
          baseOrientation: data.baseOrientation,
          workspaceLimits: data.workspaceLimits ?? p.workspaceLimits,
        })),
        trajectoryPoints: [],
      };
    }),

  addLink: () =>
    set((state) =>
      updateActiveProject(state, (p) => ({
        ...p,
        links: [
          ...p.links,
          {
            id: createId(),
            a: 1,
            alpha: 0,
            dOffset: 0,
            d: 0,
            dIsVariable: false,
            thetaOffset: 0,
            theta: 0,
            thetaIsFixed: false,
          },
        ],
      })),
    ),

  updateLink: (index, patch) =>
    set((state) =>
      updateActiveProject(state, (p) => {
        const nextLinks = [...p.links];
        if (!nextLinks[index]) return p;
        nextLinks[index] = { ...nextLinks[index], ...patch };
        return {
          ...p,
          links: nextLinks,
          workspaceLimits: remapWorkspaceLimits(p.links, nextLinks, p.workspaceLimits),
        };
      }),
    ),

  setLinks: (links) =>
    set((state) =>
      updateActiveProject(state, (p) => ({
        ...p,
        links,
        workspaceLimits: remapWorkspaceLimits(p.links, links, p.workspaceLimits),
      })),
    ),

  removeLink: (index) =>
    set((state) =>
      updateActiveProject(state, (p) => {
        const nextLinks = p.links.filter((_, i) => i !== index);
        return {
          ...p,
          links: nextLinks,
          workspaceLimits: remapWorkspaceLimits(p.links, nextLinks, p.workspaceLimits),
        };
      }),
    ),

  moveLink: (fromIndex, toIndex) =>
    set((state) =>
      updateActiveProject(state, (p) => {
        if (
          toIndex < 0 ||
          toIndex >= p.links.length ||
          fromIndex < 0 ||
          fromIndex >= p.links.length
        ) {
          return p;
        }
        const next = [...p.links];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return {
          ...p,
          links: next,
          workspaceLimits: remapWorkspaceLimits(p.links, next, p.workspaceLimits),
        };
      }),
    ),

  resetAllJoints: () =>
    set((state) =>
      updateActiveProject(state, (p) => ({
        ...p,
        links: p.links.map((l) => ({ ...l, d: 0, theta: 0 })),
      })),
    ),

  setBaseOrientation: (orientation) =>
    set((state) =>
      updateActiveProject(state, (p) => ({ ...p, baseOrientation: orientation })),
    ),

  setWorkspaceLimit: (qIndex, min, max) =>
    set((state) =>
      updateActiveProject(state, (p) => ({
        ...p,
        workspaceLimits: {
          ...p.workspaceLimits,
          [qIndex]: { min, max },
        },
      })),
    ),

  setActiveTab: (activeTab) => set({ activeTab }),
  setKinematicsSubTab: (kinematicsSubTab) => set({ kinematicsSubTab }),

  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      return { theme: next };
    }),

  setLanguage: (language) =>
    set(() => {
      try {
        localStorage.setItem(LANG_STORAGE_KEY, language);
      } catch {
        // ignore
      }
      return { language };
    }),

  setShowAxes: (showAxes) => set({ showAxes }),
  setShowLinkCoordinates: (showLinkCoordinates) => set({ showLinkCoordinates }),
  setShowTrajectory: (showTrajectory) => set({ showTrajectory }),

  appendTrajectoryPoint: (pt) =>
    set((state) => {
      const prev = state.trajectoryPoints;
      if (prev.length > 0) {
        const last = prev[prev.length - 1];
        const dx = last[0] - pt[0];
        const dy = last[1] - pt[1];
        const dz = last[2] - pt[2];
        if (dx * dx + dy * dy + dz * dz < 1e-4) {
          return state;
        }
      }
      const next = prev.length >= 600 ? [...prev.slice(-599), pt] : [...prev, pt];
      return { trajectoryPoints: next };
    }),

  clearTrajectory: () => set({ trajectoryPoints: [] }),

  requestCameraPreset: (preset) =>
    set((state) => ({
      cameraCommand: { preset, seq: (state.cameraCommand?.seq ?? 0) + 1 },
    })),

  setHighlightedLinkIndex: (highlightedLinkIndex) => set({ highlightedLinkIndex }),

  setIkTarget: (ikTarget) => set({ ikTarget }),
  setIkTargetVisible: (ikTargetVisible) => set({ ikTargetVisible }),
  setIkSolver: (ikSolver) => set({ ikSolver }),

  showToast: (message, tone = 'info') =>
    set({ toast: { id: createId(), message, tone } }),
  clearToast: () => set({ toast: null }),
}));

export function useActiveProject(): RobotProject {
  return useRobotStore(
    (s) => s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0],
  );
}
