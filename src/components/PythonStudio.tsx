import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, RotateCcw } from 'lucide-react';
import type { EnterpriseScenario, ScenarioArchitectureConfig } from '../types/rag';
import { generatePythonProject } from '../utils/pythonGenerator';

interface PythonStudioProps {
  scenario: EnterpriseScenario;
  config: ScenarioArchitectureConfig;
}

export const PythonStudio: React.FC<PythonStudioProps> = ({ scenario, config }) => {
  const generatedFiles = useMemo(
    () => generatePythonProject(scenario, config),
    [scenario, config]
  );

  const [selectedFile, setSelectedFile] = useState<string>('embeddings_store.py');
  const [customOverrides, setCustomOverrides] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);

  const overrideKey = `${scenario.id}::${selectedFile}`;
  const currentGenerated =
    generatedFiles.find((f) => f.filename === selectedFile) ?? generatedFiles[0];
  const activeCode = customOverrides[overrideKey] ?? currentGenerated.code;
  const isEdited = customOverrides[overrideKey] !== undefined;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored cleanly
    }
  };

  const handleDownloadBundle = () => {
    const combined = generatedFiles
      .map((f) => {
        const key = `${scenario.id}::${f.filename}`;
        const content = customOverrides[key] ?? f.code;
        return `# ============================================================================\n# FILE: ${f.filename}\n# PURPOSE: ${f.purpose}\n# ============================================================================\n\n${content}`;
      })
      .join('\n\n');

    const blob = new Blob([combined], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${scenario.id.replace(/-/g, '_')}_rag_pipeline.py`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleResetFile = () => {
    setCustomOverrides((prev) => {
      const next = { ...prev };
      delete next[overrideKey];
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500">
            Python 3.11+ Production Modules · Live-Synced to Editable Layers
          </div>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            {scenario.index}. {scenario.title} — Python Implementation Studio
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Active stack: <span className="font-mono text-slate-800">{config.embedding.modelId}</span> ·{' '}
            <span className="font-mono text-slate-800">{config.retrieval.vectorStore}</span> ·{' '}
            <span className="font-mono text-slate-800">{config.chunking.pythonModule}</span> ·{' '}
            <span className="font-mono text-slate-800">{config.reranking.modelId}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadBundle}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Download Python Bundle (.py)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Module Explorer */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-800">
            Generated Python Modules ({generatedFiles.length})
          </div>
          <div className="divide-y divide-slate-100">
            {generatedFiles.map((file) => {
              const active = file.filename === currentGenerated.filename;
              const modified = customOverrides[`${scenario.id}::${file.filename}`] !== undefined;
              return (
                <button
                  key={file.filename}
                  type="button"
                  onClick={() => setSelectedFile(file.filename)}
                  className={`w-full px-4 py-3 text-left transition-colors flex items-start gap-2.5 cursor-pointer ${
                    active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <FileCode2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      active ? 'text-blue-700' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-900 truncate">
                        {file.filename}
                      </span>
                      {modified && (
                        <span className="text-[10px] font-medium text-amber-700 shrink-0">
                          Edited
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                      {file.purpose}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Editable Python Code Surface */}
        <section className="lg:col-span-8 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-semibold text-slate-100">
                {currentGenerated.filename}
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-400">
                {isEdited ? 'Custom local edit' : 'Synced with editable layers'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {isEdited && (
                <button
                  type="button"
                  onClick={handleResetFile}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-300 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Resync Layer
                </button>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded border border-slate-700 whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
          </div>

          <textarea
            aria-label={`Editable Python code for ${currentGenerated.filename}`}
            spellCheck={false}
            value={activeCode}
            onChange={(e) =>
              setCustomOverrides((prev) => ({
                ...prev,
                [overrideKey]: e.target.value,
              }))
            }
            rows={24}
            className="w-full p-4 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed focus:outline-none resize-y"
          />
        </section>
      </div>
    </div>
  );
};
