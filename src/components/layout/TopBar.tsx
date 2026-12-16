import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderPlus,
  Moon,
  Pencil,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useActiveProject, useRobotStore } from '@/store/robot-store';
import { translate } from '@/lib/i18n';
import {
  exportLinksToCSV,
  exportProjectToJSON,
  parseLinksFromCSV,
  parseProjectFromJSON,
  triggerFileDownload,
} from '@/lib/io';
import type { AppTab } from '@/types/robot';

export function TopBar() {
  const projects = useRobotStore((s) => s.projects);
  const activeProject = useActiveProject();
  const activeTab = useRobotStore((s) => s.activeTab);
  const setActiveTab = useRobotStore((s) => s.setActiveTab);
  const setActiveProject = useRobotStore((s) => s.setActiveProject);
  const createProject = useRobotStore((s) => s.createProject);
  const duplicateActiveProject = useRobotStore((s) => s.duplicateActiveProject);
  const renameActiveProject = useRobotStore((s) => s.renameActiveProject);
  const deleteProject = useRobotStore((s) => s.deleteProject);
  const importProjectData = useRobotStore((s) => s.importProjectData);
  const theme = useRobotStore((s) => s.theme);
  const toggleTheme = useRobotStore((s) => s.toggleTheme);
  const lang = useRobotStore((s) => s.language);
  const setLanguage = useRobotStore((s) => s.setLanguage);
  const showToast = useRobotStore((s) => s.showToast);

  const [projectsOpen, setProjectsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const projectsRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (projectsRef.current && !projectsRef.current.contains(e.target as Node)) {
        setProjectsOpen(false);
        setIsRenaming(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const tabs: { id: AppTab; label: string; icon: typeof SlidersHorizontal }[] = [
    { id: 'editor', label: translate(lang, 'editor'), icon: SlidersHorizontal },
    { id: 'kinematics', label: translate(lang, 'kinematics'), icon: Activity },
    { id: 'analysis', label: translate(lang, 'analysis'), icon: BarChart3 },
    { id: 'matlab', label: translate(lang, 'matlabCode'), icon: Code2 },
  ];

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = String(ev.target?.result ?? '');
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = parseProjectFromJSON(text);
          importProjectData({ ...parsed, asNewProject: true });
        } else {
          const parsed = parseLinksFromCSV(text);
          const baseName = file.name.replace(/\.[^.]+$/, '');
          importProjectData({
            name: baseName,
            links: parsed.links,
            baseOrientation: parsed.baseOrientation,
            asNewProject: false,
          });
        }
        showToast(translate(lang, 'importSuccess'), 'success');
      } catch {
        showToast(translate(lang, 'importError'), 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const safeFileBase = activeProject.name.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'roboviz';

  const handleExportJSON = () => {
    triggerFileDownload(
      exportProjectToJSON(activeProject),
      `${safeFileBase}.roboviz.json`,
      'application/json',
    );
    setExportOpen(false);
  };

  const handleExportCSV = (includeOrientation: boolean) => {
    triggerFileDownload(
      exportLinksToCSV(activeProject.links, activeProject.baseOrientation, includeOrientation),
      includeOrientation ? `${safeFileBase}_dh.csv` : `${safeFileBase}_excel.csv`,
      'text/csv;charset=utf-8',
    );
    setExportOpen(false);
  };

  const commitRename = () => {
    if (renameDraft.trim()) {
      renameActiveProject(renameDraft.trim());
    }
    setIsRenaming(false);
  };

  return (
    <header className="z-30 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4">
      {/* Left: Brand + Project Switcher */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/30">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4 text-[var(--accent)]"
            >
              <path d="M5 19h14" />
              <path d="M8 19v-3a2 2 0 0 1 2-2h1" />
              <path d="m11 14 4-6" />
              <circle cx="15" cy="8" r="2" />
              <path d="m16.5 6.5 2.5-2.5" />
            </svg>
          </div>
          <span className="hidden xs:inline text-sm font-semibold tracking-tight text-[var(--text-primary)] sm:inline">
            RoboViz
          </span>
        </div>

        <span className="hidden h-4 w-px bg-[var(--border-subtle)] sm:block" />

        {/* Project Dropdown */}
        <div ref={projectsRef} className="relative">
          <button
            type="button"
            onClick={() => setProjectsOpen((o) => !o)}
            className="flex max-w-[135px] sm:max-w-[180px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 sm:px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
          >
            <span className="truncate">{activeProject.name}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          </button>

          {projectsOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {translate(lang, 'projects')} ({projects.length})
              </div>

              {isRenaming ? (
                <div className="flex items-center gap-1 px-1.5 py-1">
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setIsRenaming(false);
                    }}
                    className="w-full rounded-md border border-[var(--accent)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={commitRename}
                    className="rounded-md bg-[var(--accent)] p-1 text-slate-950"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}

              <div className="max-h-48 overflow-y-auto space-y-0.5 py-1">
                {projects.map((p) => {
                  const active = p.id === activeProject.id;
                  return (
                    <div
                      key={p.id}
                      className={`group flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProject(p.id);
                          setProjectsOpen(false);
                        }}
                        className="flex-1 truncate text-left"
                      >
                        {p.name}
                        <span className="ml-1.5 font-mono text-[10px] opacity-60">
                          {p.links.length}L
                        </span>
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteProject(p.id);
                          }}
                          title={translate(lang, 'deleteProject')}
                          className="ml-1 rounded p-0.5 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-1 border-t border-[var(--border-subtle)] pt-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    createProject();
                    setProjectsOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {translate(lang, 'newProject')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenameDraft(activeProject.name);
                    setIsRenaming(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {translate(lang, 'renameProject')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    duplicateActiveProject();
                    setProjectsOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {translate(lang, 'duplicateProject')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center: Navigation Tabs (Desktop) */}
      <nav className="hidden md:flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-all ${
                isActive
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[var(--accent)]' : ''}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: I/O, Language, Theme */}
      <div className="flex items-center gap-1.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.csv"
          onChange={handleImportFile}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title={translate(lang, 'importFile')}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <Upload className="h-3.5 w-3.5" />
        </button>

        {/* Export Menu */}
        <div ref={exportRef} className="relative">
          <button
            type="button"
            onClick={() => setExportOpen((o) => !o)}
            title={translate(lang, 'exportJSON')}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          {exportOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-xl">
              <button
                type="button"
                onClick={handleExportJSON}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <FileJson className="h-3.5 w-3.5 text-[var(--accent)]" />
                {translate(lang, 'exportJSON')}
              </button>
              <button
                type="button"
                onClick={() => handleExportCSV(true)}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                {translate(lang, 'exportCSV')}
              </button>
              <button
                type="button"
                onClick={() => handleExportCSV(false)}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-amber-400" />
                {translate(lang, 'exportExcelCSV')}
              </button>
            </div>
          )}
        </div>

        <span className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" />

        {/* Language Toggle */}
        <button
          type="button"
          onClick={() => setLanguage(lang === 'ru' ? 'en' : 'ru')}
          className="flex h-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-[11px] font-semibold uppercase text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {lang}
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? translate(lang, 'themeLight') : translate(lang, 'themeDark')}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </div>
    </header>
  );
}
