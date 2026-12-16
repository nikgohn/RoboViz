import { useMemo } from 'react';
import { Axis3D, Compass, Crosshair, Eraser, Route } from 'lucide-react';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import { computeForwardKinematics, getVariableJoints } from '@/lib/kinematics';
import { translate } from '@/lib/i18n';
import type { CameraPreset } from '@/types/robot';

function fmt(val: number, digits: number): string {
  const cleaned = Math.abs(val) < Math.pow(10, -(digits + 1)) ? 0 : val;
  return cleaned.toFixed(digits);
}

export function ViewportHUD() {
  const project = useActiveProject();
  const lang = useRobotStore((s) => s.language);
  const showAxes = useRobotStore((s) => s.showAxes);
  const setShowAxes = useRobotStore((s) => s.setShowAxes);
  const showLinkCoordinates = useRobotStore((s) => s.showLinkCoordinates);
  const setShowLinkCoordinates = useRobotStore((s) => s.setShowLinkCoordinates);
  const showTrajectory = useRobotStore((s) => s.showTrajectory);
  const setShowTrajectory = useRobotStore((s) => s.setShowTrajectory);
  const trajectoryCount = useRobotStore((s) => s.trajectoryPoints.length);
  const clearTrajectory = useRobotStore((s) => s.clearTrajectory);
  const requestCameraPreset = useRobotStore((s) => s.requestCameraPreset);

  const fk = useMemo(
    () => computeForwardKinematics(project.links, project.baseOrientation),
    [project.links, project.baseOrientation],
  );
  const dof = useMemo(() => getVariableJoints(project.links).length, [project.links]);
  const reach = fk.endEffectorLocal.length();

  const presets: { id: CameraPreset; label: string }[] = [
    { id: 'iso', label: translate(lang, 'cameraIso') },
    { id: 'top', label: translate(lang, 'cameraTop') },
    { id: 'front', label: translate(lang, 'cameraFront') },
    { id: 'side', label: translate(lang, 'cameraSide') },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 sm:p-3.5">
      {/* Top Row: Display Toggles & Camera Presets */}
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-2">
        <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)]/85 p-0.5 sm:p-1 backdrop-blur-md shadow-sm">
          <button
            type="button"
            onClick={() => setShowAxes(!showAxes)}
            title={translate(lang, 'showAxes')}
            className={`flex items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors ${
              showAxes
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Axis3D className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{translate(lang, 'showAxes')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLinkCoordinates(!showLinkCoordinates)}
            title={translate(lang, 'showCoordinates')}
            className={`flex items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors ${
              showLinkCoordinates
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{translate(lang, 'showCoordinates')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTrajectory(!showTrajectory)}
            title={translate(lang, 'showTrajectory')}
            className={`flex items-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors ${
              showTrajectory
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Route className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{translate(lang, 'showTrajectory')}</span>
          </button>

          {trajectoryCount > 1 && (
            <button
              type="button"
              onClick={clearTrajectory}
              title={translate(lang, 'clearTrajectory')}
              className="flex items-center gap-1 rounded-md px-1.5 sm:px-2 py-1 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Camera Presets */}
        <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)]/85 p-0.5 sm:p-1 backdrop-blur-md shadow-sm">
          <Compass className="hidden sm:block ml-1.5 mr-0.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => requestCameraPreset(p.id)}
              className="rounded-md px-1.5 sm:px-2 py-1 font-mono text-[10px] sm:text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Telemetry HUD */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 sm:gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]/88 px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 backdrop-blur-md shadow-lg">
          {/* Position XYZ */}
          <div className="space-y-0.5 sm:space-y-1">
            <div className="hidden sm:block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {translate(lang, 'hudEndEffector')}
            </div>
            <div className="flex items-center gap-2.5 sm:gap-3 font-mono text-[11px] sm:text-xs">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                <span className="text-[var(--text-muted)]">X</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {fmt(fk.endEffectorLocal.x, 3)}
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span className="text-[var(--text-muted)]">Y</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {fmt(fk.endEffectorLocal.y, 3)}
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                <span className="text-[var(--text-muted)]">Z</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {fmt(fk.endEffectorLocal.z, 3)}
                </span>
              </span>
            </div>
          </div>

          <div className="hidden h-7 w-px bg-[var(--border-subtle)] sm:block" />

          {/* Orientation RPY */}
          <div className="hidden space-y-1 sm:block">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {translate(lang, 'hudOrientation')}
            </div>
            <div className="flex items-center gap-3 font-mono text-xs">
              <span>
                <span className="text-[var(--text-muted)]">R </span>
                <span className="text-[var(--text-primary)]">
                  {fmt(fk.endEffectorEulerDeg.roll, 1)}°
                </span>
              </span>
              <span>
                <span className="text-[var(--text-muted)]">P </span>
                <span className="text-[var(--text-primary)]">
                  {fmt(fk.endEffectorEulerDeg.pitch, 1)}°
                </span>
              </span>
              <span>
                <span className="text-[var(--text-muted)]">Y </span>
                <span className="text-[var(--text-primary)]">
                  {fmt(fk.endEffectorEulerDeg.yaw, 1)}°
                </span>
              </span>
            </div>
          </div>

          <div className="hidden h-7 w-px bg-[var(--border-subtle)] md:block" />

          {/* Metrics */}
          <div className="hidden items-center gap-3 md:flex">
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {translate(lang, 'hudDof')}
              </div>
              <div className="font-mono text-xs font-semibold text-[var(--accent)]">{dof}</div>
            </div>
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {translate(lang, 'hudLinks')}
              </div>
              <div className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                {project.links.length}
              </div>
            </div>
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {translate(lang, 'hudReach')}
              </div>
              <div className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                {reach.toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
