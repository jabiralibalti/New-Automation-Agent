import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, Folder } from 'lucide-react';
import type { PythonFileNode } from '../types/ieas.ts';
import { apiJson } from '../lib/api.ts';

export function PythonProjectPage() {
  const [files, setFiles] = useState<PythonFileNode[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('README.md');
  const [fileContent, setFileContent] = useState<string>('');
  const [fileDesc, setFileDesc] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiJson<{ files: PythonFileNode[] }>('/api/python-project/files')
      .then((res) => {
        setFiles(res.files);
        if (res.files.length > 0 && !res.files.some((f) => f.path === 'README.md')) {
          setSelectedPath(res.files[0].path);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    apiJson<{ path: string; content: string; description: string }>(
      `/api/python-project/file?path=${encodeURIComponent(selectedPath)}`
    )
      .then((res) => {
        setFileContent(res.content);
        setFileDesc(res.description);
      })
      .catch(() => {
        setFileContent('# Unable to load file preview.');
      });
  }, [selectedPath]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(fileContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = selectedPath.split('/').pop() || 'file.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Group files by folder
  const grouped = new Map<string, PythonFileNode[]>();
  for (const f of files) {
    const arr = grouped.get(f.folder) ?? [];
    arr.push(f);
    grouped.set(f.folder, arr);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Python CrewAI + Ollama Project
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Complete modular local Python codebase ({files.length} files): 6 CrewAI agents, LiteLLM + Ollama defaults, SQLite schema, 7-page Streamlit + Plotly dashboard, Gmail SMTP sender, Windows Task Scheduler worker, pytest suite, and beginner setup README.
          </p>
        </div>
        <a
          href="/api/python-project/download"
          download="Innovation-Email-Automation-System.zip"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Download Complete ZIP
        </a>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg px-5 py-4 text-xs text-slate-700 grid grid-cols-1 md:grid-cols-4 gap-4">
        <div>
          <div className="font-semibold text-slate-900">1. Pull Local Model</div>
          <code className="mt-1 block font-mono text-slate-600">ollama pull llama3.2</code>
        </div>
        <div>
          <div className="font-semibold text-slate-900">2. Install Packages</div>
          <code className="mt-1 block font-mono text-slate-600">pip install -r requirements.txt</code>
        </div>
        <div>
          <div className="font-semibold text-slate-900">3. Run Tests</div>
          <code className="mt-1 block font-mono text-slate-600">pytest -v</code>
        </div>
        <div>
          <div className="font-semibold text-slate-900">4. Start Dashboard</div>
          <code className="mt-1 block font-mono text-slate-600">streamlit run app.py</code>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden max-h-[640px] overflow-y-auto">
          <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50">
            Innovation-Email-Automation-System/
          </div>
          {loading ? (
            <div className="p-4 text-xs text-slate-500">Loading project files...</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {Array.from(grouped.entries()).map(([folder, list]) => (
                <div key={folder} className="py-2">
                  {folder !== '/' && (
                    <div className="px-4 py-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      <Folder className="h-3.5 w-3.5" />
                      {folder}/
                    </div>
                  )}
                  <ul>
                    {list.map((f) => {
                      const active = selectedPath === f.path;
                      return (
                        <li key={f.path}>
                          <button
                            type="button"
                            onClick={() => setSelectedPath(f.path)}
                            className={`w-full text-left px-4 py-1.5 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                              folder !== '/' ? 'pl-8' : ''
                            } ${
                              active
                                ? 'bg-slate-900 text-white font-medium'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 truncate font-mono">
                              <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
                              <span className="truncate">{f.name}</span>
                            </span>
                            <span className={`font-mono tabular-nums shrink-0 ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                              {Math.max(1, Math.round(f.size / 1024))}KB
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </aside>

        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono text-sm font-semibold text-slate-900 truncate">{selectedPath}</div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">{fileDesc}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Save File
              </button>
            </div>
          </div>
          <pre className="p-5 text-xs font-mono text-slate-100 bg-slate-950 overflow-auto max-h-[560px] leading-relaxed">
            {fileContent}
          </pre>
        </section>
      </div>
    </div>
  );
}
