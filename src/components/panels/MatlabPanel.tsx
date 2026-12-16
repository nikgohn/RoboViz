import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import { translate } from '@/lib/i18n';
import { generateMatlabCode } from '@/lib/matlab';
import { triggerFileDownload } from '@/lib/io';

export function MatlabPanel() {
  const project = useActiveProject();
  const lang = useRobotStore((s) => s.language);

  const [useNonStandardBase, setUseNonStandardBase] = useState(false);
  const [baseAnglesInDegrees, setBaseAnglesInDegrees] = useState(false);
  const [useComplexSliders, setUseComplexSliders] = useState(false);
  const [copied, setCopied] = useState(false);

  const code = useMemo(
    () =>
      generateMatlabCode(project.links, project.baseOrientation, project.workspaceLimits, {
        robotName: project.name,
        useNonStandardBase,
        baseAnglesInDegrees,
        useComplexSliders,
        labels: {
          controlTitle: translate(lang, 'matlabRobotControlTitle'),
          globalPoseTitle: translate(lang, 'matlabGlobalPoseTitle'),
          localPoseTitle: translate(lang, 'matlabLocalPoseTitle'),
          jointControlTitle: translate(lang, 'matlabJointControlTitle'),
          poseX: translate(lang, 'matlabPoseX'),
          poseY: translate(lang, 'matlabPoseY'),
          poseZ: translate(lang, 'matlabPoseZ'),
          poseRoll: translate(lang, 'matlabPoseRoll'),
          posePitch: translate(lang, 'matlabPosePitch'),
          poseYaw: translate(lang, 'matlabPoseYaw'),
        },
      }),
    [
      project.links,
      project.baseOrientation,
      project.workspaceLimits,
      project.name,
      useNonStandardBase,
      baseAnglesInDegrees,
      useComplexSliders,
      lang,
    ],
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const safeName = project.name.replace(/[^a-zA-Z0-9_]/g, '_') || 'RoboViz';
    triggerFileDownload(code, `${safeName}.m`, 'text/plain;charset=utf-8');
  };

  const lines = code.split('\n');

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            {translate(lang, 'matlabTitle')}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">{translate(lang, 'matlabDesc')}</p>
        </div>

        {/* Options */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-xs font-medium text-[var(--text-primary)]">
                {translate(lang, 'matlabNonStandardBase')}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {translate(lang, 'matlabNonStandardBaseDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={useNonStandardBase}
              onChange={(e) => setUseNonStandardBase(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-xs font-medium text-[var(--text-primary)]">
                {translate(lang, 'matlabAnglesInDeg')}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {translate(lang, 'matlabAnglesInDegDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={baseAnglesInDegrees}
              onChange={(e) => setBaseAnglesInDegrees(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3">
            <div>
              <div className="text-xs font-medium text-[var(--text-primary)]">
                {translate(lang, 'matlabInteractiveGui')}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {translate(lang, 'matlabInteractiveGuiDesc')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={useComplexSliders}
              onChange={(e) => setUseComplexSliders(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
          </label>
        </div>

        {/* Code Viewer */}
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-2">
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {(project.name.replace(/[^a-zA-Z0-9_]/g, '_') || 'RoboViz')}.m
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-400">{translate(lang, 'copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    {translate(lang, 'copyCode')}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-slate-950 transition-opacity hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                {translate(lang, 'downloadMFile')}
              </button>
            </div>
          </div>

          <div className="max-h-[520px] overflow-auto bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i}>
                    <td className="select-none pr-4 text-right text-[11px] text-[var(--text-muted)]/60 align-top">
                      {i + 1}
                    </td>
                    <td className="whitespace-pre text-[var(--text-primary)]">{line}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
