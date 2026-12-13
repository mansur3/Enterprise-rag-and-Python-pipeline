import React, { useEffect, useState } from 'react';
import { Code2, Grid, Layers, Menu, Play, X } from 'lucide-react';
import { ENTERPRISE_SCENARIOS } from './data/enterpriseScenarios';
import type {
  AccessRole,
  KnowledgeDocument,
  ScenarioArchitectureConfig,
  ScenarioId,
} from './types/rag';
import { LayerStudio } from './components/LayerStudio';
import { LiveRunner } from './components/LiveRunner';
import { PythonStudio } from './components/PythonStudio';
import { MaturityMatrix } from './components/MaturityMatrix';

type WorkspaceView = 'layers' | 'runner' | 'python' | 'matrix';

const STORAGE_KEY_CONFIGS = 'rag_foundry_configs_v1';
const STORAGE_KEY_DOCS = 'rag_foundry_docs_v1';

function loadInitialConfigs(): Record<ScenarioId, ScenarioArchitectureConfig> {
  const defaults = {} as Record<ScenarioId, ScenarioArchitectureConfig>;
  for (const s of ENTERPRISE_SCENARIOS) {
    defaults[s.id] = s.defaultConfig;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONFIGS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<ScenarioId, ScenarioArchitectureConfig>>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function loadInitialDocs(): Record<ScenarioId, KnowledgeDocument[]> {
  const defaults = {} as Record<ScenarioId, KnowledgeDocument[]>;
  for (const s of ENTERPRISE_SCENARIOS) {
    defaults[s.id] = s.documents;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DOCS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<ScenarioId, KnowledgeDocument[]>>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

const VIEW_LABELS: Record<WorkspaceView, string> = {
  layers: 'Editable Layers',
  runner: 'Live Runner',
  python: 'Python Studio',
  matrix: 'Maturity Matrix',
};

export default function App() {
  const [activeScenarioId, setActiveScenarioId] = useState<ScenarioId>('hr-policy');
  const [activeView, setActiveView] = useState<WorkspaceView>('layers');
  const [configs, setConfigs] = useState<Record<ScenarioId, ScenarioArchitectureConfig>>(
    loadInitialConfigs
  );
  const [docsByScenario, setDocsByScenario] = useState<Record<ScenarioId, KnowledgeDocument[]>>(
    loadInitialDocs
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CONFIGS, JSON.stringify(configs));
    } catch {
      // Ignore quota issues
    }
  }, [configs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DOCS, JSON.stringify(docsByScenario));
    } catch {
      // Ignore quota issues
    }
  }, [docsByScenario]);

  const activeScenario =
    ENTERPRISE_SCENARIOS.find((s) => s.id === activeScenarioId) ?? ENTERPRISE_SCENARIOS[0];
  const activeConfig = configs[activeScenario.id] ?? activeScenario.defaultConfig;
  const activeDocs = docsByScenario[activeScenario.id] ?? activeScenario.documents;

  const updateCurrentConfig = (next: ScenarioArchitectureConfig) => {
    setConfigs((prev) => ({ ...prev, [activeScenario.id]: next }));
  };

  const updateCurrentDocs = (next: KnowledgeDocument[]) => {
    setDocsByScenario((prev) => ({ ...prev, [activeScenario.id]: next }));
  };

  const resetCurrentScenario = () => {
    setConfigs((prev) => ({ ...prev, [activeScenario.id]: activeScenario.defaultConfig }));
    setDocsByScenario((prev) => ({ ...prev, [activeScenario.id]: activeScenario.documents }));
  };

  const handleRoleChange = (role: AccessRole) => {
    updateCurrentConfig({
      ...activeConfig,
      security: { ...activeConfig.security, activeRole: role },
    });
  };

  const navItems: { id: WorkspaceView; label: string; icon: React.ReactNode }[] = [
    { id: 'layers', label: 'Editable Layers', icon: <Layers className="w-4 h-4" /> },
    { id: 'runner', label: 'Live Runner', icon: <Play className="w-4 h-4" /> },
    { id: 'python', label: 'Python Studio', icon: <Code2 className="w-4 h-4" /> },
    { id: 'matrix', label: 'Maturity Matrix', icon: <Grid className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Left Sidebar (268px SaaS Workspace Navigation) */}
      <aside className="hidden lg:flex lg:flex-col w-[268px] shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen overflow-y-auto">
        <div className="px-5 h-14 border-b border-slate-200 flex items-center">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            RAG Foundry
          </span>
        </div>

        <div className="p-3 space-y-6 flex-1">
          {/* Primary Views */}
          <div>
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500">
              Workbench Views
            </div>
            <nav className="space-y-0.5">
              {navItems.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* 6 Enterprise Use Cases */}
          <div>
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500">
              Enterprise Use Cases (L1–L6)
            </div>
            <div className="space-y-1">
              {ENTERPRISE_SCENARIOS.map((sc) => {
                const selected = sc.id === activeScenarioId;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setActiveScenarioId(sc.id);
                      if (activeView === 'matrix') setActiveView('layers');
                    }}
                    className={`w-full text-left px-2.5 py-2.5 rounded-md transition-colors cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-baseline gap-2">
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          selected ? 'text-blue-300' : 'text-slate-400'
                        }`}
                      >
                        {sc.index}
                      </span>
                      <span className="text-xs font-semibold leading-snug truncate">
                        {sc.title}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 pl-6 truncate ${
                        selected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {sc.industry} · Level {sc.maturityLevel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 text-[11px] text-slate-500">
          Enterprise RAG Architecture Studio
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-50 w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 flex flex-col overflow-y-auto">
            <div className="px-4 h-14 border-b border-slate-200 flex items-center justify-between">
              <span className="text-base font-bold tracking-tight text-slate-900">RAG Foundry</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 space-y-5">
              <div className="space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md ${
                      activeView === item.id
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="border-t border-slate-200 pt-4 space-y-1">
                {ENTERPRISE_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setActiveScenarioId(sc.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-md text-xs ${
                      sc.id === activeScenarioId
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {sc.index}. {sc.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual SaaS Top Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs text-slate-500 truncate"
            >
              <span className="font-semibold text-slate-900 lg:hidden">RAG Foundry</span>
              <span className="lg:hidden" aria-hidden="true">/</span>
              <span className="truncate">
                {activeScenario.index}. {activeScenario.title}
              </span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 whitespace-nowrap">
                {VIEW_LABELS[activeView]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeView !== 'runner' ? (
              <button
                type="button"
                onClick={() => setActiveView('runner')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run Live Pipeline
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveView('python')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                Inspect Python Code
              </button>
            )}
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          {activeView === 'layers' && (
            <LayerStudio
              scenario={activeScenario}
              config={activeConfig}
              documents={activeDocs}
              onChangeConfig={updateCurrentConfig}
              onChangeDocuments={updateCurrentDocs}
              onResetDefaults={resetCurrentScenario}
              onJumpToRunner={() => setActiveView('runner')}
            />
          )}

          {activeView === 'runner' && (
            <LiveRunner
              scenario={activeScenario}
              config={activeConfig}
              documents={activeDocs}
              onChangeRole={handleRoleChange}
              onJumpToLayers={() => setActiveView('layers')}
            />
          )}

          {activeView === 'python' && (
            <PythonStudio scenario={activeScenario} config={activeConfig} />
          )}

          {activeView === 'matrix' && (
            <MaturityMatrix
              scenarios={ENTERPRISE_SCENARIOS}
              activeScenarioId={activeScenarioId}
              onSelectScenario={(id) => {
                setActiveScenarioId(id);
                setActiveView('layers');
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
