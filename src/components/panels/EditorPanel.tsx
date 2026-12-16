import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import { translate } from '@/lib/i18n';
import { getJointLimits, getQIndexForLink } from '@/lib/kinematics';
import type { DHLink } from '@/types/robot';

type JointKind = 'revolute' | 'prismatic' | 'fixed';

function getJointKind(link: DHLink): JointKind {
  if (link.dIsVariable) return 'prismatic';
  if (!link.thetaIsFixed) return 'revolute';
  return 'fixed';
}

function CompactNumericInput({
  label,
  value,
  step = 0.1,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-0.5">
      <span className="block font-mono text-[10px] font-medium text-[var(--text-muted)]">
        {label}
      </span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          onChange(Number.isNaN(parsed) ? 0 : parsed);
        }}
        className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
      />
    </label>
  );
}

function LinkCard({
  link,
  index,
  total,
}: {
  link: DHLink;
  index: number;
  total: number;
}) {
  const [expanded, setExpanded] = useState(true);
  const project = useActiveProject();
  const lang = useRobotStore((s) => s.language);
  const updateLink = useRobotStore((s) => s.updateLink);
  const removeLink = useRobotStore((s) => s.removeLink);
  const moveLink = useRobotStore((s) => s.moveLink);
  const highlightedLinkIndex = useRobotStore((s) => s.highlightedLinkIndex);
  const setHighlightedLinkIndex = useRobotStore((s) => s.setHighlightedLinkIndex);

  const kind = getJointKind(link);
  const isHighlighted = highlightedLinkIndex === index;

  const dQ = getQIndexForLink(project.links, index, 'd');
  const dLim = getJointLimits(project.workspaceLimits, dQ, 'd');

  const thQ = getQIndexForLink(project.links, index, 'theta');
  const thLim = getJointLimits(project.workspaceLimits, thQ, 'theta');

  const setJointKind = (next: JointKind) => {
    if (next === 'revolute') {
      updateLink(index, { dIsVariable: false, thetaIsFixed: false });
    } else if (next === 'prismatic') {
      updateLink(index, { dIsVariable: true, thetaIsFixed: true });
    } else {
      updateLink(index, { dIsVariable: false, thetaIsFixed: true });
    }
  };

  const accentBorder = isHighlighted
    ? kind === 'prismatic'
      ? 'border-amber-500/70 ring-1 ring-amber-500/30'
      : 'border-[var(--accent)] ring-1 ring-[var(--accent)]/30'
    : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]';

  const dotColor =
    kind === 'prismatic'
      ? 'bg-amber-400'
      : kind === 'revolute'
        ? 'bg-sky-400'
        : 'bg-slate-400';

  return (
    <div
      onMouseEnter={() => setHighlightedLinkIndex(index)}
      onMouseLeave={() => setHighlightedLinkIndex(null)}
      onFocus={() => setHighlightedLinkIndex(index)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setHighlightedLinkIndex(null);
        }
      }}
      className={`overflow-hidden rounded-xl border bg-[var(--bg-surface)] transition-all ${accentBorder}`}
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 bg-[var(--bg-elevated)]/55 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          )}
          <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
          <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
            {translate(lang, 'link')} {index + 1}
          </span>
          {!expanded && (
            <span className="truncate font-mono text-[10px] text-[var(--text-muted)]">
              a={link.a} · α={link.alpha}° · d₀={link.dOffset} · θ₀={link.thetaOffset}°
            </span>
          )}
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => moveLink(index, index - 1)}
            className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-25"
          >
            <ArrowUp className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => moveLink(index, index + 1)}
            className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] disabled:opacity-25"
          >
            <ArrowDown className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => removeLink(index)}
            className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-rose-500/15 hover:text-rose-400"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-2.5 p-2.5">
          {/* 3-Way Joint Type Segmented Switcher */}
          <div className="grid grid-cols-3 gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
            {(
              [
                {
                  id: 'revolute',
                  label: translate(lang, 'revolute'),
                  activeCls: 'bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/35',
                },
                {
                  id: 'prismatic',
                  label: translate(lang, 'prismatic'),
                  activeCls: 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/35',
                },
                {
                  id: 'fixed',
                  label: translate(lang, 'fixedJoint'),
                  activeCls:
                    'bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setJointKind(opt.id)}
                className={`rounded-md py-1 text-[11px] font-medium transition-all ${
                  kind === opt.id
                    ? opt.activeCls
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* 4-Column Compact DH Parameters Row */}
          <div className="grid grid-cols-4 gap-1.5">
            <CompactNumericInput
              label="a"
              value={link.a}
              step={0.1}
              onChange={(v) => updateLink(index, { a: v })}
            />
            <CompactNumericInput
              label="α°"
              value={link.alpha}
              step={15}
              onChange={(v) => updateLink(index, { alpha: v })}
            />
            <CompactNumericInput
              label="d₀"
              value={link.dOffset}
              step={0.1}
              onChange={(v) => updateLink(index, { dOffset: v })}
            />
            <CompactNumericInput
              label="θ₀°"
              value={link.thetaOffset}
              step={15}
              onChange={(v) => updateLink(index, { thetaOffset: v })}
            />
          </div>

          {/* Single Active Variable Slider (only when Revolute or Prismatic) */}
          {kind === 'revolute' && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2.5 py-1.5">
              <span className="font-mono text-[11px] font-semibold text-sky-400">
                θ{index + 1}
              </span>
              <input
                type="range"
                min={thLim.min}
                max={thLim.max}
                step={1}
                value={link.theta}
                onChange={(e) => updateLink(index, { theta: parseFloat(e.target.value) })}
                className="cad-slider flex-1"
              />
              <span className="w-11 text-right font-mono text-xs text-[var(--text-primary)]">
                {link.theta.toFixed(0)}°
              </span>
              <button
                type="button"
                onClick={() => updateLink(index, { theta: 0 })}
                title={translate(lang, 'reset')}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          )}

          {kind === 'prismatic' && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2.5 py-1.5">
              <span className="font-mono text-[11px] font-semibold text-amber-400">
                d{index + 1}
              </span>
              <input
                type="range"
                min={dLim.min}
                max={dLim.max}
                step={0.05}
                value={link.d}
                onChange={(e) => updateLink(index, { d: parseFloat(e.target.value) })}
                className="cad-slider cad-slider-amber flex-1"
              />
              <span className="w-11 text-right font-mono text-xs text-[var(--text-primary)]">
                {link.d.toFixed(2)}
              </span>
              <button
                type="button"
                onClick={() => updateLink(index, { d: 0 })}
                title={translate(lang, 'reset')}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function EditorPanel() {
  const project = useActiveProject();
  const lang = useRobotStore((s) => s.language);
  const addLink = useRobotStore((s) => s.addLink);
  const setBaseOrientation = useRobotStore((s) => s.setBaseOrientation);
  const [baseOpen, setBaseOpen] = useState(
    project.baseOrientation.x !== 0 ||
      project.baseOrientation.y !== 0 ||
      project.baseOrientation.z !== 0,
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Panel Header */}
      <div className="border-b border-[var(--border-subtle)] px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {translate(lang, 'dhParameters')}
            </h2>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              {translate(lang, 'dhParametersDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={addLink}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-slate-950 whitespace-nowrap transition-opacity hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            {translate(lang, 'addLink')}
          </button>
        </div>

        {/* Collapsible Base Orientation */}
        <div className="mt-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => setBaseOpen((o) => !o)}
              className="flex flex-1 items-center gap-1.5 text-left"
            >
              {baseOpen ? (
                <ChevronDown className="h-3 w-3 text-[var(--text-muted)]" />
              ) : (
                <ChevronRight className="h-3 w-3 text-[var(--text-muted)]" />
              )}
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {translate(lang, 'baseOrientation')}
              </span>
              {!baseOpen && (
                <span className="ml-1 font-mono text-[11px] text-[var(--text-secondary)]">
                  ({project.baseOrientation.x}°, {project.baseOrientation.y}°,{' '}
                  {project.baseOrientation.z}°)
                </span>
              )}
            </button>
            {(project.baseOrientation.x !== 0 ||
              project.baseOrientation.y !== 0 ||
              project.baseOrientation.z !== 0) && (
              <button
                type="button"
                onClick={() => setBaseOrientation({ x: 0, y: 0, z: 0 })}
                className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
                {translate(lang, 'reset')}
              </button>
            )}
          </div>

          {baseOpen && (
            <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] p-2">
              {(['x', 'y', 'z'] as const).map((axis) => (
                <div key={axis} className="relative">
                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] font-bold uppercase text-[var(--text-muted)]">
                    {axis}
                  </span>
                  <input
                    type="number"
                    step={15}
                    value={project.baseOrientation[axis]}
                    onChange={(e) =>
                      setBaseOrientation({
                        ...project.baseOrientation,
                        [axis]: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-1 pl-6 pr-2 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Links List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {project.links.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-muted)]">
            {translate(lang, 'noLinks')}
          </div>
        ) : (
          project.links.map((link, idx) => (
            <LinkCard
              key={link.id}
              link={link}
              index={idx}
              total={project.links.length}
            />
          ))
        )}
      </div>
    </div>
  );
}
