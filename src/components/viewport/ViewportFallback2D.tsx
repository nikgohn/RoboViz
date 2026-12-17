import { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import { computeForwardKinematics } from '@/lib/kinematics';
import { translate } from '@/lib/i18n';

/**
 * Lightweight 2D orthographic CAD projection (X-Z side view) used when WebGL
 * cannot be initialized (e.g. headless/cloud Chrome without GPU support).
 */
export function ViewportFallback2D() {
  const project = useActiveProject();
  const lang = useRobotStore((s) => s.language);
  const ikTarget = useRobotStore((s) => s.ikTarget);
  const ikTargetVisible = useRobotStore((s) => s.ikTargetVisible);
  const highlightedLinkIndex = useRobotStore((s) => s.highlightedLinkIndex);

  const fk = useMemo(
    () => computeForwardKinematics(project.links, project.baseOrientation),
    [project.links, project.baseOrientation],
  );

  // Project points onto X-Z plane (base frame, Z up)
  const points = fk.frames.map((f) => ({ x: f.localPosition.x, z: f.localPosition.z }));
  const allX = [...points.map((p) => p.x), ...(ikTargetVisible ? [ikTarget.x] : []), 0];
  const allZ = [...points.map((p) => p.z), ...(ikTargetVisible ? [ikTarget.z] : []), 0];

  const maxExtent = Math.max(
    2.5,
    ...allX.map((v) => Math.abs(v)),
    ...allZ.map((v) => Math.abs(v)),
  );
  const scale = 140 / maxExtent;
  const cx = 220;
  const cy = 220;
  const toSvg = (x: number, z: number) => ({
    sx: cx + x * scale,
    sy: cy - z * scale,
  });

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center bg-[var(--bg-canvas)] p-6">
      <svg
        viewBox="0 0 440 340"
        className="h-full max-h-[420px] w-full max-w-[560px]"
        role="img"
        aria-label="2D XZ Manipulator Projection"
      >
        {/* Subtle grid */}
        {[-3, -2, -1, 0, 1, 2, 3].map((step) => {
          const offset = (step * 140) / 3;
          return (
            <g key={step}>
              <line
                x1={cx + offset}
                y1={20}
                x2={cx + offset}
                y2={320}
                stroke="currentColor"
                className="text-[var(--border-subtle)]"
                strokeWidth={step === 0 ? 1.5 : 0.75}
                strokeDasharray={step === 0 ? undefined : '3 3'}
              />
              <line
                x1={20}
                y1={cy - offset}
                x2={420}
                y2={cy - offset}
                stroke="currentColor"
                className="text-[var(--border-subtle)]"
                strokeWidth={step === 0 ? 1.5 : 0.75}
                strokeDasharray={step === 0 ? undefined : '3 3'}
              />
            </g>
          );
        })}

        {/* Axis labels */}
        <text x="404" y={cy - 6} className="fill-rose-400 font-mono text-[11px] font-semibold">
          +X
        </text>
        <text x={cx + 6} y="34" className="fill-sky-400 font-mono text-[11px] font-semibold">
          +Z
        </text>

        {/* Base pedestal */}
        <rect
          x={cx - 18}
          y={cy}
          width={36}
          height={10}
          rx={3}
          className="fill-slate-600/80"
        />

        {/* Robot links */}
        {points.slice(0, -1).map((pt, idx) => {
          const next = points[idx + 1];
          const p1 = toSvg(pt.x, pt.z);
          const p2 = toSvg(next.x, next.z);
          const isHighlighted = highlightedLinkIndex === idx;
          const isPrismatic = project.links[idx]?.dIsVariable;
          return (
            <line
              key={idx}
              x1={p1.sx}
              y1={p1.sy}
              x2={p2.sx}
              y2={p2.sy}
              stroke={
                isHighlighted
                  ? isPrismatic
                    ? '#f59e0b'
                    : '#38bdf8'
                  : isPrismatic
                    ? '#d97706'
                    : '#0ea5e9'
              }
              strokeWidth={isHighlighted ? 7 : 5}
              strokeLinecap="round"
            />
          );
        })}

        {/* Joints */}
        {points.map((pt, idx) => {
          const { sx, sy } = toSvg(pt.x, pt.z);
          const isEnd = idx === points.length - 1;
          return (
            <circle
              key={idx}
              cx={sx}
              cy={sy}
              r={isEnd ? 6 : 5}
              className={
                isEnd
                  ? 'fill-sky-400 stroke-[var(--bg-canvas)]'
                  : 'fill-slate-200 stroke-slate-700'
              }
              strokeWidth={2}
            />
          );
        })}

        {/* IK Target */}
        {ikTargetVisible && (() => {
          const t = toSvg(ikTarget.x, ikTarget.z);
          return (
            <g>
              <circle cx={t.sx} cy={t.sy} r={9} fill="none" stroke="#f43f5e" strokeWidth={1.5} strokeDasharray="3 2" />
              <circle cx={t.sx} cy={t.sy} r={4} fill="#f43f5e" />
            </g>
          );
        })()}
      </svg>

      {/* Subtle status notice */}
      <div className="mt-2 flex max-w-md items-start gap-2.5 rounded-xl border border-amber-500/30 bg-[var(--bg-panel)]/90 px-3.5 py-2.5 text-xs shadow-sm backdrop-blur-md">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="space-y-0.5">
          <div className="font-semibold text-[var(--text-primary)]">
            {translate(lang, 'webglUnavailableTitle')}
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            {translate(lang, 'webglUnavailableDesc')}
          </p>
        </div>
      </div>
    </div>
  );
}
