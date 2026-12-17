import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Crosshair, Play, RotateCcw, Sparkles, AlertTriangle } from 'lucide-react';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import { translate } from '@/lib/i18n';
import {
  computeForwardKinematics,
  getJointLimits,
  getQIndexForLink,
  getVariableJoints,
  interpolateJointAngle,
} from '@/lib/kinematics';
import { solveIK } from '@/lib/ik';
import type { DHLink, IKResult, IKSolverType, KinematicsSubTab } from '@/types/robot';

export function KinematicsPanel() {
  const project = useActiveProject();
  const lang = useRobotStore((s) => s.language);
  const subTab = useRobotStore((s) => s.kinematicsSubTab);
  const setSubTab = useRobotStore((s) => s.setKinematicsSubTab);
  const updateLink = useRobotStore((s) => s.updateLink);
  const setLinks = useRobotStore((s) => s.setLinks);
  const resetAllJoints = useRobotStore((s) => s.resetAllJoints);
  const setWorkspaceLimit = useRobotStore((s) => s.setWorkspaceLimit);

  const ikTarget = useRobotStore((s) => s.ikTarget);
  const setIkTarget = useRobotStore((s) => s.setIkTarget);
  const ikTargetVisible = useRobotStore((s) => s.ikTargetVisible);
  const setIkTargetVisible = useRobotStore((s) => s.setIkTargetVisible);
  const ikSolver = useRobotStore((s) => s.ikSolver);
  const setIkSolver = useRobotStore((s) => s.setIkSolver);

  const [tolerance, setTolerance] = useState(0.01);
  const [lastResult, setLastResult] = useState<IKResult | null>(null);
  const animRef = useRef<number | null>(null);

  const variableJoints = useMemo(() => getVariableJoints(project.links), [project.links]);

  // Show IK target automatically when entering IK tab
  useEffect(() => {
    if (subTab === 'inverse') {
      setIkTargetVisible(true);
    }
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [subTab, setIkTargetVisible]);

  const animateToSolvedLinks = (from: DHLink[], to: DHLink[]) => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    const start = performance.now();
    const duration = 360;
    const limitsSnapshot = project.workspaceLimits;

    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const interpolated = from.map((src, i) => {
        const thetaQ = getQIndexForLink(from, i, 'theta');
        const thetaLimits = getJointLimits(limitsSnapshot, thetaQ, 'theta');
        return {
          ...src,
          theta: src.thetaIsFixed
            ? src.theta
            : interpolateJointAngle(src.theta, to[i].theta, ease, thetaLimits),
          d: src.d + (to[i].d - src.d) * ease,
        };
      });
      setLinks(interpolated);
      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = null;
      }
    };
    animRef.current = requestAnimationFrame(step);
  };

  const handleSolveIK = () => {
    const startLinks = project.links.map((l) => ({ ...l }));
    const res = solveIK(
      startLinks,
      project.baseOrientation,
      ikTarget,
      project.workspaceLimits,
      { solver: ikSolver, tolerance },
    );
    setLastResult(res);
    animateToSolvedLinks(startLinks, res.links);
  };

  const handleSyncTarget = () => {
    const fk = computeForwardKinematics(project.links, project.baseOrientation);
    setIkTarget({
      x: Number(fk.endEffectorLocal.x.toFixed(3)),
      y: Number(fk.endEffectorLocal.y.toFixed(3)),
      z: Number(fk.endEffectorLocal.z.toFixed(3)),
    });
  };

  const subTabs: { id: KinematicsSubTab; label: string }[] = [
    { id: 'forward', label: translate(lang, 'forwardKinematics') },
    { id: 'inverse', label: translate(lang, 'inverseKinematics') },
    { id: 'workspace', label: translate(lang, 'workspace') },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sub-tab header */}
      <div className="border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-md py-1.5 text-xs font-medium transition-all ${
                subTab === t.id
                  ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm ring-1 ring-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-tab content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* === FORWARD KINEMATICS === */}
        {subTab === 'forward' && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {translate(lang, 'jointControl')}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {translate(lang, 'jointControlDesc')}
                </p>
              </div>
              {variableJoints.length > 0 && (
                <button
                  type="button"
                  onClick={resetAllJoints}
                  className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  {translate(lang, 'resetAllJoints')}
                </button>
              )}
            </div>

            {variableJoints.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-muted)]">
                {translate(lang, 'noVariableJoints')}
              </div>
            ) : (
              <div className="space-y-2.5">
                {variableJoints.map((v) => {
                  const link = project.links[v.linkIndex];
                  const lim = getJointLimits(project.workspaceLimits, v.qIndex, v.type);
                  const isPrismatic = v.type === 'd';
                  const val = isPrismatic ? link.d : link.theta;
                  return (
                    <div
                      key={`${v.linkIndex}-${v.type}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                              isPrismatic
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-sky-500/15 text-sky-400'
                            }`}
                          >
                            q{v.qIndex}
                          </span>
                          <span className="text-xs font-medium text-[var(--text-primary)]">
                            {isPrismatic ? `d${v.linkIndex + 1}` : `θ${v.linkIndex + 1}`}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            [{lim.min}..{lim.max}
                            {isPrismatic ? '' : '°'}]
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                            {isPrismatic ? val.toFixed(2) : `${val.toFixed(1)}°`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateLink(v.linkIndex, isPrismatic ? { d: 0 } : { theta: 0 })
                            }
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={lim.min}
                        max={lim.max}
                        step={isPrismatic ? 0.05 : 1}
                        value={val}
                        onChange={(e) => {
                          const num = parseFloat(e.target.value);
                          updateLink(v.linkIndex, isPrismatic ? { d: num } : { theta: num });
                        }}
                        className={`cad-slider w-full ${isPrismatic ? 'cad-slider-amber' : ''}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* === INVERSE KINEMATICS === */}
        {subTab === 'inverse' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {translate(lang, 'ikTargetTitle')}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {translate(lang, 'ikTargetDesc')}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSyncTarget}
                className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <Crosshair className="h-3 w-3 text-[var(--accent)]" />
                {translate(lang, 'ikSyncTarget')}
              </button>
            </div>

            {/* Target XYZ */}
            <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              {(
                [
                  { axis: 'x', color: 'text-rose-400' },
                  { axis: 'y', color: 'text-emerald-400' },
                  { axis: 'z', color: 'text-sky-400' },
                ] as const
              ).map(({ axis, color }) => (
                <label key={axis} className="space-y-1">
                  <span className={`block font-mono text-[11px] font-semibold uppercase ${color}`}>
                    {axis}
                  </span>
                  <input
                    type="number"
                    step={0.1}
                    value={ikTarget[axis]}
                    onChange={(e) =>
                      setIkTarget({
                        ...ikTarget,
                        [axis]: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </label>
              ))}
            </div>

            {/* Solver Settings */}
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {translate(lang, 'ikSolverLabel')}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'dls', label: translate(lang, 'ikSolverDLS') },
                      { id: 'ccd', label: translate(lang, 'ikSolverCCD') },
                    ] as { id: IKSolverType; label: string }[]
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setIkSolver(s.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                        ikSolver === s.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="text-xs text-[var(--text-secondary)]">
                  {translate(lang, 'ikTolerance')}
                </label>
                <input
                  type="number"
                  step={0.005}
                  min={0.001}
                  max={0.5}
                  value={tolerance}
                  onChange={(e) => setTolerance(Math.max(0.001, parseFloat(e.target.value) || 0.01))}
                  className="w-24 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between pt-1">
                <span className="text-xs text-[var(--text-secondary)]">
                  {translate(lang, 'ikShowTarget')}
                </span>
                <input
                  type="checkbox"
                  checked={ikTargetVisible}
                  onChange={(e) => setIkTargetVisible(e.target.checked)}
                  className="h-4 w-4 accent-rose-500"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleSolveIK}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-slate-950 shadow-sm transition-opacity hover:opacity-90"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {translate(lang, 'ikSolve')}
            </button>

            {lastResult && (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  lastResult.converged
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {lastResult.converged ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                  )}
                  {lastResult.converged
                    ? translate(lang, 'ikConverged')
                    : translate(lang, 'ikApproximate')}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] opacity-90">
                  <div>
                    {translate(lang, 'ikErrorLabel')}: {lastResult.error.toFixed(4)}
                  </div>
                  <div>
                    {translate(lang, 'ikIterationsLabel')}: {lastResult.iterations}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* === WORKSPACE LIMITS === */}
        {subTab === 'workspace' && (
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                {translate(lang, 'workspaceTitle')}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {translate(lang, 'workspaceDesc')}
              </p>
            </div>

            {variableJoints.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-muted)]">
                {translate(lang, 'noVariableJoints')}
              </div>
            ) : (
              variableJoints.map((v) => {
                const lim = getJointLimits(project.workspaceLimits, v.qIndex, v.type);
                const isPrismatic = v.type === 'd';
                return (
                  <div
                    key={`${v.linkIndex}-${v.type}`}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="font-mono text-[var(--accent)]">
                        q{v.qIndex} ({isPrismatic ? `d${v.linkIndex + 1}` : `θ${v.linkIndex + 1}°`})
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {translate(lang, 'link')} {v.linkIndex + 1}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-[10px] uppercase text-[var(--text-muted)]">
                          {translate(lang, 'min')}
                        </span>
                        <input
                          type="number"
                          step={isPrismatic ? 0.5 : 15}
                          value={lim.min}
                          onChange={(e) =>
                            setWorkspaceLimit(v.qIndex, parseFloat(e.target.value) || 0, lim.max)
                          }
                          className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] uppercase text-[var(--text-muted)]">
                          {translate(lang, 'max')}
                        </span>
                        <input
                          type="number"
                          step={isPrismatic ? 0.5 : 15}
                          value={lim.max}
                          onChange={(e) =>
                            setWorkspaceLimit(v.qIndex, lim.min, parseFloat(e.target.value) || 0)
                          }
                          className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        />
                      </label>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
