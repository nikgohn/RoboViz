import { useMemo, useState } from 'react';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import { translate } from '@/lib/i18n';
import { computeForwardKinematics, createDHMatrix, matrixToRows } from '@/lib/kinematics';
import type { DHLink } from '@/types/robot';

const DESIGNATIONS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

function fmtDeg(val: number): string {
  const cleaned = Math.abs(val) < 1e-4 ? 0 : val;
  return `${cleaned.toFixed(2)}°`;
}

function fmtCoord(val: number): string {
  const cleaned = Math.abs(val) < 1e-4 ? 0 : val;
  return cleaned.toFixed(2);
}

function formatNumeric(val: number): string {
  const cleaned = Math.abs(val) < 1e-6 ? 0 : val;
  return cleaned.toFixed(3);
}

function buildSymbolicCells(link: DHLink, linkIdx: number, startVarIndex: number): string[][] {
  const i = linkIdx + 1;
  let varCount = startVarIndex;

  let thetaSym: string;
  if (link.thetaIsFixed) {
    thetaSym = (((link.theta + link.thetaOffset) * Math.PI) / 180).toFixed(2);
  } else {
    varCount++;
    const off = link.thetaOffset !== 0 ? `+${link.thetaOffset}°` : '';
    thetaSym = `q${varCount}${off}`;
  }

  let dSym: string;
  if (link.dIsVariable) {
    varCount++;
    const off = link.dOffset !== 0 ? `+${link.dOffset}` : '';
    dSym = `q${varCount}${off}`;
  } else {
    dSym = String(Number((link.d + link.dOffset).toFixed(3)));
  }

  const aSym = link.a !== 0 ? `L${i}` : '0';
  const cosTh = link.thetaIsFixed
    ? Math.cos(((link.theta + link.thetaOffset) * Math.PI) / 180).toFixed(2)
    : `cos(${thetaSym})`;
  const sinTh = link.thetaIsFixed
    ? Math.sin(((link.theta + link.thetaOffset) * Math.PI) / 180).toFixed(2)
    : `sin(${thetaSym})`;
  const negSinTh = link.thetaIsFixed
    ? (-Math.sin(((link.theta + link.thetaOffset) * Math.PI) / 180)).toFixed(2)
    : `-sin(${thetaSym})`;

  const cosA = Number(Math.cos((link.alpha * Math.PI) / 180).toFixed(2));
  const sinA = Number(Math.sin((link.alpha * Math.PI) / 180).toFixed(2));

  const mul = (sym: string, f: number): string => {
    if (Math.abs(f) < 1e-6) return '0';
    const num = Number(sym);
    if (!Number.isNaN(num) && Number.isFinite(num)) {
      const p = num * f;
      return (Math.abs(p) < 1e-6 ? 0 : p).toFixed(2);
    }
    if (f === 1) return sym;
    if (f === -1) return sym.startsWith('-') ? sym.slice(1) : `-${sym}`;
    return `${f.toFixed(2)}·${sym}`;
  };

  return [
    [cosTh, mul(negSinTh, cosA), mul(sinTh, sinA), aSym === '0' ? '0' : `${aSym}·${cosTh}`],
    [sinTh, mul(cosTh, cosA), mul(cosTh, -sinA), aSym === '0' ? '0' : `${aSym}·${sinTh}`],
    ['0', sinA.toFixed(2), cosA.toFixed(2), dSym],
    ['0', '0', '0', '1'],
  ];
}

function MatrixCard({ title, rows }: { title: string; rows: string[][] }) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
      <div className="mb-2.5 font-mono text-xs font-semibold text-[var(--accent)]">{title}</div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono text-xs">
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="border-b border-[var(--border-subtle)]/60 last:border-b-0"
              >
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={`px-2.5 py-1.5 text-center whitespace-nowrap ${
                      cIdx === 3 && rIdx < 3
                        ? 'text-[var(--accent)] font-medium'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AnalysisPanel() {
  const project = useActiveProject();
  const lang = useRobotStore((s) => s.language);
  const [matrixMode, setMatrixMode] = useState<'symbolic' | 'numeric'>('symbolic');

  const fk = useMemo(
    () => computeForwardKinematics(project.links, project.baseOrientation),
    [project.links, project.baseOrientation],
  );

  const linkMatrices = useMemo(() => {
    let varCursor = 0;
    return project.links.map((link, idx) => {
      const startVar = varCursor;
      if (!link.thetaIsFixed) varCursor++;
      if (link.dIsVariable) varCursor++;

      const numeric = matrixToRows(
        createDHMatrix(link.a, link.alpha, link.d + link.dOffset, link.theta + link.thetaOffset),
      ).map((r) => r.map(formatNumeric));

      const symbolic = buildSymbolicCells(link, idx, startVar);
      return { idx, symbolic, numeric };
    });
  }, [project.links]);

  const finalRows = useMemo(
    () => matrixToRows(fk.finalLocalMatrix).map((r) => r.map(formatNumeric)),
    [fk.finalLocalMatrix],
  );

  const getJointType = (p: DHLink) => {
    if (p.dIsVariable) return translate(lang, 'jointTypePrismatic');
    if (!p.thetaIsFixed) return translate(lang, 'jointTypeRevolute');
    return translate(lang, 'jointTypeFixed');
  };

  const getLinkName = (p: DHLink) => {
    if (p.dIsVariable) return translate(lang, 'linkTypeSlider');
    if (!p.thetaIsFixed) return translate(lang, 'linkTypeCrank');
    return translate(lang, 'linkTypeFixed');
  };

  const getMotionType = (p: DHLink) => {
    if (p.dIsVariable) return translate(lang, 'motionTranslational');
    if (!p.thetaIsFixed) return translate(lang, 'motionRotational');
    return '—';
  };

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {translate(lang, 'analysisTitle')}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{translate(lang, 'analysisDesc')}</p>
        </div>

        {/* Kinematic Pairs & Mechanism Links */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
              {translate(lang, 'kinematicPairsTitle')}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                    <th className="px-4 py-2 font-medium">{translate(lang, 'colDesignation')}</th>
                    <th className="px-4 py-2 font-medium">{translate(lang, 'colLinks')}</th>
                    <th className="px-4 py-2 font-medium">{translate(lang, 'colName')}</th>
                    <th className="px-4 py-2 font-medium">{translate(lang, 'colClass')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/60">
                  {project.links.map((link, idx) => (
                    <tr key={link.id}>
                      <td className="px-4 py-2 font-mono font-semibold text-[var(--accent)]">
                        {DESIGNATIONS[idx] ?? `J${idx + 1}`}
                      </td>
                      <td className="px-4 py-2 font-mono text-[var(--text-secondary)]">
                        {idx}–{idx + 1}
                      </td>
                      <td className="px-4 py-2 text-[var(--text-primary)]">{getJointType(link)}</td>
                      <td className="px-4 py-2 font-mono text-[var(--text-muted)]">5(H)</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
              {translate(lang, 'mechanismLinksTitle')}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                    <th className="px-4 py-2 font-medium">№</th>
                    <th className="px-4 py-2 font-medium">{translate(lang, 'colName')}</th>
                    <th className="px-4 py-2 font-medium">{translate(lang, 'colMotion')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/60">
                  <tr>
                    <td className="px-4 py-2 font-mono text-[var(--text-muted)]">0</td>
                    <td className="px-4 py-2 text-[var(--text-primary)]">
                      {translate(lang, 'linkTypeBase')}
                    </td>
                    <td className="px-4 py-2 text-[var(--text-muted)]">—</td>
                  </tr>
                  {project.links.map((link, idx) => (
                    <tr key={link.id}>
                      <td className="px-4 py-2 font-mono text-[var(--text-secondary)]">{idx + 1}</td>
                      <td className="px-4 py-2 text-[var(--text-primary)]">{getLinkName(link)}</td>
                      <td className="px-4 py-2 text-[var(--text-secondary)]">
                        {getMotionType(link)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Cumulative Euler Angles */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
            {translate(lang, 'eulerAnglesTitle')}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  <th className="px-4 py-2 font-medium">{translate(lang, 'link')}</th>
                  <th className="px-4 py-2 font-medium">Roll (X)</th>
                  <th className="px-4 py-2 font-medium">Pitch (Y)</th>
                  <th className="px-4 py-2 font-medium">Yaw (Z)</th>
                  <th className="px-4 py-2 font-medium">Position (X, Y, Z)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/60 font-mono">
                {fk.frames.map((frame) => (
                  <tr
                    key={frame.index}
                    className={
                      frame.index === fk.frames.length - 1 && fk.frames.length > 1
                        ? 'bg-[var(--accent-soft)]/50 font-semibold'
                        : ''
                    }
                  >
                    <td className="px-4 py-2 font-sans text-[var(--text-primary)]">
                      {frame.index === 0
                        ? translate(lang, 'baseFrameLabel')
                        : frame.index === fk.frames.length - 1
                          ? `${frame.index} (${translate(lang, 'baseToToolLabel')})`
                          : frame.index}
                    </td>
                    <td className="px-4 py-2 text-[var(--text-primary)]">
                      {fmtDeg(frame.eulerDeg.roll)}
                    </td>
                    <td className="px-4 py-2 text-[var(--text-primary)]">
                      {fmtDeg(frame.eulerDeg.pitch)}
                    </td>
                    <td className="px-4 py-2 text-[var(--text-primary)]">
                      {fmtDeg(frame.eulerDeg.yaw)}
                    </td>
                    <td className="px-4 py-2 text-[var(--text-secondary)]">
                      ({fmtCoord(frame.localPosition.x)}, {fmtCoord(frame.localPosition.y)},{' '}
                      {fmtCoord(frame.localPosition.z)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Transformation Matrices */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {translate(lang, 'matricesTitle')}
            </h3>
            <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setMatrixMode('symbolic')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  matrixMode === 'symbolic'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {translate(lang, 'matricesSymbolic')}
              </button>
              <button
                type="button"
                onClick={() => setMatrixMode('numeric')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  matrixMode === 'numeric'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {translate(lang, 'matricesNumeric')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {linkMatrices.map((m) => (
              <MatrixCard
                key={m.idx}
                title={`A_${m.idx}→${m.idx + 1}`}
                rows={matrixMode === 'symbolic' ? m.symbolic : m.numeric}
              />
            ))}

            {project.links.length > 0 && (
              <MatrixCard title={translate(lang, 'finalTransformMatrix')} rows={finalRows} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
