import { useMemo, useState } from 'react';
import { AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import { computeForwardKinematics } from '@/lib/kinematics';
import { translate } from '@/lib/i18n';
import type { DHLink, IKTarget } from '@/types/robot';

type PlaneId = 'xz' | 'xy' | 'yz';

interface PlaneSpec {
  id: PlaneId;
  titleKey: 'viewFrontXZ' | 'viewTopXY' | 'viewSideYZ';
  hLabel: string;
  vLabel: string;
  hColor: string;
  vColor: string;
  project: (p: { x: number; y: number; z: number }) => { h: number; v: number };
  showPedestal: boolean;
}

const PLANES: PlaneSpec[] = [
  {
    id: 'xz',
    titleKey: 'viewFrontXZ',
    hLabel: '+X',
    vLabel: '+Z',
    hColor: 'fill-rose-400',
    vColor: 'fill-sky-400',
    project: (p) => ({ h: p.x, v: p.z }),
    showPedestal: true,
  },
  {
    id: 'xy',
    titleKey: 'viewTopXY',
    hLabel: '+X',
    vLabel: '+Y',
    hColor: 'fill-rose-400',
    vColor: 'fill-emerald-400',
    project: (p) => ({ h: p.x, v: p.y }),
    showPedestal: false,
  },
  {
    id: 'yz',
    titleKey: 'viewSideYZ',
    hLabel: '+Y',
    vLabel: '+Z',
    hColor: 'fill-emerald-400',
    vColor: 'fill-sky-400',
    project: (p) => ({ h: p.y, v: p.z }),
    showPedestal: true,
  },
];

function OrthoProjectionCard({
  spec,
  title,
  frames,
  links,
  maxExtent,
  ikTarget,
  ikTargetVisible,
  highlightedLinkIndex,
  isExpanded,
  onToggleExpand,
}: {
  spec: PlaneSpec;
  title: string;
  frames: { x: number; y: number; z: number }[];
  links: DHLink[];
  maxExtent: number;
  ikTarget: IKTarget;
  ikTargetVisible: boolean;
  highlightedLinkIndex: number | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
}) {
  const size = 280;
  const cx = size / 2;
  const cy = spec.showPedestal ? size * 0.6 : size / 2;
  const radius = size * 0.36;
  const scale = radius / maxExtent;

  const toSvg = (h: number, v: number) => ({
    sx: cx + h * scale,
    sy: cy - v * scale,
  });

  const projected = frames.map((f) => spec.project(f));
  const targetProj = spec.project(ikTarget);

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-2.5 py-1.5">
        <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
          {title}
        </span>
        <button
          type="button"
          onClick={onToggleExpand}
          className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          title={title}
        >
          {isExpanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center p-1.5">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className={isExpanded ? 'h-full max-h-[420px] w-full max-w-[420px]' : 'h-full max-h-[260px] w-full'}
          role="img"
          aria-label={title}
        >
          {/* Coordinate grid */}
          {[-2, -1, 0, 1, 2].map((step) => {
            const d = (step * radius) / 2;
            return (
              <g key={step}>
                <line
                  x1={cx + d}
                  y1={14}
                  x2={cx + d}
                  y2={size - 14}
                  stroke="currentColor"
                  className="text-[var(--border-subtle)]"
                  strokeWidth={step === 0 ? 1.4 : 0.7}
                  strokeDasharray={step === 0 ? undefined : '3 3'}
                />
                <line
                  x1={14}
                  y1={cy - d}
                  x2={size - 14}
                  y2={cy - d}
                  stroke="currentColor"
                  className="text-[var(--border-subtle)]"
                  strokeWidth={step === 0 ? 1.4 : 0.7}
                  strokeDasharray={step === 0 ? undefined : '3 3'}
                />
              </g>
            );
          })}

          {/* Axis labels */}
          <text
            x={size - 28}
            y={cy - 6}
            className={`${spec.hColor} font-mono text-[10px] font-semibold`}
          >
            {spec.hLabel}
          </text>
          <text
            x={cx + 6}
            y={24}
            className={`${spec.vColor} font-mono text-[10px] font-semibold`}
          >
            {spec.vLabel}
          </text>

          {/* Base marker */}
          {spec.showPedestal ? (
            <rect
              x={cx - 14}
              y={cy}
              width={28}
              height={8}
              rx={2.5}
              className="fill-slate-600/80"
            />
          ) : (
            <circle
              cx={cx}
              cy={cy}
              r={10}
              fill="none"
              stroke="currentColor"
              className="text-slate-500/70"
              strokeWidth={1.5}
              strokeDasharray="2 2"
            />
          )}

          {/* Robot links */}
          {projected.slice(0, -1).map((pt, idx) => {
            const next = projected[idx + 1];
            const p1 = toSvg(pt.h, pt.v);
            const p2 = toSvg(next.h, next.v);
            const isHighlighted = highlightedLinkIndex === idx;
            const isPrismatic = links[idx]?.dIsVariable;
            const hasAnyHighlight = highlightedLinkIndex !== null;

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
                strokeOpacity={hasAnyHighlight && !isHighlighted ? 0.35 : 1}
                strokeWidth={isHighlighted ? 6 : 4.5}
                strokeLinecap="round"
              />
            );
          })}

          {/* Joints & End-Effector */}
          {projected.map((pt, idx) => {
            const { sx, sy } = toSvg(pt.h, pt.v);
            const isEnd = idx === projected.length - 1;
            return (
              <circle
                key={idx}
                cx={sx}
                cy={sy}
                r={isEnd ? 5.5 : 4}
                className={
                  isEnd
                    ? 'fill-sky-400 stroke-[var(--bg-canvas)]'
                    : 'fill-slate-200 stroke-slate-700'
                }
                strokeWidth={1.8}
              />
            );
          })}

          {/* IK Target */}
          {ikTargetVisible && (() => {
            const t = toSvg(targetProj.h, targetProj.v);
            return (
              <g>
                <circle
                  cx={t.sx}
                  cy={t.sy}
                  r={8}
                  fill="none"
                  stroke="#f43f5e"
                  strokeWidth={1.4}
                  strokeDasharray="3 2"
                />
                <circle cx={t.sx} cy={t.sy} r={3.5} fill="#f43f5e" />
              </g>
            );
          })()}
        </svg>
      </div>
    </div>
  );
}

/**
 * 3-view orthographic CAD projection (Front X-Z, Top X-Y, Side Y-Z) with unified
 * metric scale, used when WebGL cannot be initialized (e.g. cloud/headless Chrome).
 */
export function ViewportFallback2D() {
  const project = useActiveProject();
  const lang = useRobotStore((s) => s.language);
  const ikTarget = useRobotStore((s) => s.ikTarget);
  const ikTargetVisible = useRobotStore((s) => s.ikTargetVisible);
  const highlightedLinkIndex = useRobotStore((s) => s.highlightedLinkIndex);
  const [expandedPlane, setExpandedPlane] = useState<PlaneId | null>(null);

  const fk = useMemo(
    () => computeForwardKinematics(project.links, project.baseOrientation),
    [project.links, project.baseOrientation],
  );

  const frameCoords = useMemo(
    () =>
      fk.frames.map((f) => ({
        x: f.localPosition.x,
        y: f.localPosition.y,
        z: f.localPosition.z,
      })),
    [fk.frames],
  );

  // Shared metric scale across all 3 orthographic views
  const maxExtent = useMemo(() => {
    const vals: number[] = [2.2];
    for (const f of frameCoords) {
      vals.push(Math.abs(f.x), Math.abs(f.y), Math.abs(f.z));
    }
    if (ikTargetVisible) {
      vals.push(Math.abs(ikTarget.x), Math.abs(ikTarget.y), Math.abs(ikTarget.z));
    }
    return Math.max(...vals) * 1.15;
  }, [frameCoords, ikTarget, ikTargetVisible]);

  const visiblePlanes = expandedPlane
    ? PLANES.filter((p) => p.id === expandedPlane)
    : PLANES;

  return (
    <div className="flex h-full w-full flex-col justify-center gap-3 overflow-y-auto bg-[var(--bg-canvas)] px-3.5 pt-14 pb-20">
      {/* Compact status banner */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-[var(--bg-panel)]/90 px-3 py-1.5 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="truncate font-medium text-[var(--text-primary)]">
            {translate(lang, 'webglUnavailableTitle')}
          </span>
        </div>
        {expandedPlane && (
          <button
            type="button"
            onClick={() => setExpandedPlane(null)}
            className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--border-strong)]"
          >
            {translate(lang, 'viewAllThree')}
          </button>
        )}
      </div>

      {/* 3 Synchronized Orthographic Views */}
      <div
        className={`mx-auto grid w-full max-w-5xl flex-1 gap-2.5 ${
          expandedPlane ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'
        }`}
      >
        {visiblePlanes.map((spec) => (
          <OrthoProjectionCard
            key={spec.id}
            spec={spec}
            title={translate(lang, spec.titleKey)}
            frames={frameCoords}
            links={project.links}
            maxExtent={maxExtent}
            ikTarget={ikTarget}
            ikTargetVisible={ikTargetVisible}
            highlightedLinkIndex={highlightedLinkIndex}
            isExpanded={expandedPlane === spec.id}
            onToggleExpand={() =>
              setExpandedPlane((prev) => (prev === spec.id ? null : spec.id))
            }
          />
        ))}
      </div>
    </div>
  );
}
