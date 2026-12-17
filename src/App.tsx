import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Box,
  Code2,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
} from 'lucide-react';
import { TopBar } from '@/components/layout/TopBar';
import { RobotViewport } from '@/components/viewport/RobotViewport';
import { ViewportErrorBoundary } from '@/components/viewport/ViewportErrorBoundary';
import { ViewportHUD } from '@/components/viewport/ViewportHUD';
import { EditorPanel } from '@/components/panels/EditorPanel';
import { KinematicsPanel } from '@/components/panels/KinematicsPanel';
import { AnalysisPanel } from '@/components/panels/AnalysisPanel';
import { MatlabPanel } from '@/components/panels/MatlabPanel';
import { useRobotStore } from '@/store/robot-store';
import { translate } from '@/lib/i18n';
import type { AppTab } from '@/types/robot';

type MobileViewportMode = 'split' | 'full3d' | 'collapsed';

export function App() {
  const activeTab = useRobotStore((s) => s.activeTab);
  const setActiveTab = useRobotStore((s) => s.setActiveTab);
  const lang = useRobotStore((s) => s.language);
  const theme = useRobotStore((s) => s.theme);
  const toast = useRobotStore((s) => s.toast);
  const clearToast = useRobotStore((s) => s.clearToast);

  const [mobile3DMode, setMobile3DMode] = useState<MobileViewportMode>('split');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(clearToast, 3200);
    return () => clearTimeout(timer);
  }, [toast, clearToast]);

  const isWidePanel = activeTab === 'analysis' || activeTab === 'matlab';

  const mobileTabs: { id: AppTab; label: string; icon: typeof SlidersHorizontal }[] = [
    { id: 'editor', label: translate(lang, 'editor'), icon: SlidersHorizontal },
    { id: 'kinematics', label: translate(lang, 'kinematics'), icon: Activity },
    { id: 'analysis', label: translate(lang, 'analysis'), icon: BarChart3 },
    { id: 'matlab', label: translate(lang, 'matlabCode'), icon: Code2 },
  ];

  // Mobile visibility logic:
  // - On Editor/Kinematics (< md): vertical split (3D on top, panel below) with full-3D / collapsed toggle
  // - On Analysis/MATLAB (< xl): full panel unless user toggles 3D split/full
  const showViewportOnMobile = isWidePanel
    ? mobile3DMode === 'full3d'
    : mobile3DMode !== 'collapsed';

  const showPanelOnMobile = mobile3DMode !== 'full3d';

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopBar />

      <main className="relative flex flex-1 flex-col-reverse md:flex-row overflow-hidden">
        {/* Inspector / Analytical Panel */}
        <aside
          className={`flex flex-col border-t md:border-t-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] overflow-hidden ${
            showPanelOnMobile ? 'flex-1 md:flex-none' : 'hidden md:flex'
          } ${
            isWidePanel
              ? 'w-full xl:w-[58%] md:shrink-0'
              : 'w-full md:w-[370px] lg:w-[410px] md:shrink-0'
          }`}
        >
          {activeTab === 'editor' && <EditorPanel />}
          {activeTab === 'kinematics' && <KinematicsPanel />}
          {activeTab === 'analysis' && <AnalysisPanel />}
          {activeTab === 'matlab' && <MatlabPanel />}
        </aside>

        {/* Persistent 3D CAD Viewport (never unmounts across tabs!) */}
        <section
          className={`relative overflow-hidden bg-[var(--bg-canvas)] ${
            showViewportOnMobile
              ? mobile3DMode === 'full3d'
                ? 'flex-1 w-full'
                : 'h-[40dvh] shrink-0 w-full md:h-auto md:flex-1'
              : 'hidden'
          } ${isWidePanel ? 'xl:block xl:flex-1 xl:h-auto' : 'md:block md:flex-1 md:h-auto'}`}
        >
          <ViewportErrorBoundary>
            <RobotViewport />
          </ViewportErrorBoundary>
          <ViewportHUD />

          {/* Mobile 3D size toggle (bottom-right of 3D pane) */}
          <div className="md:hidden pointer-events-auto absolute bottom-2 right-2 z-20 flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)]/90 p-0.5 backdrop-blur-md shadow-md">
            <button
              type="button"
              onClick={() =>
                setMobile3DMode((m) => (m === 'full3d' ? 'split' : 'full3d'))
              }
              aria-label="Toggle fullscreen 3D"
              className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              {mobile3DMode === 'full3d' ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </section>

        {/* Floating 3D restore pill on mobile when 3D is hidden */}
        {!showViewportOnMobile && (
          <button
            type="button"
            onClick={() => setMobile3DMode(isWidePanel ? 'full3d' : 'split')}
            className="md:hidden fixed bottom-16 right-3 z-30 flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--bg-surface)]/95 px-3 py-1.5 text-xs font-semibold text-[var(--accent)] shadow-lg backdrop-blur-md"
          >
            <Box className="h-3.5 w-3.5" />
            3D
          </button>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden z-30 grid grid-cols-4 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1 py-1">
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (mobile3DMode === 'full3d') setMobile3DMode('split');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition-colors ${
                isActive
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-16 md:bottom-4 right-4 z-50 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-xl backdrop-blur-md ${
            toast.tone === 'error'
              ? 'border-rose-500/40 bg-rose-950/90 text-rose-200'
              : toast.tone === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
export default App;
