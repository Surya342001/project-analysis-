import { useState } from 'react'
import { streamText } from '../utils/stream'

export default function FlowDiagram({ project }) {
  const [mermaidCode, setMermaidCode] = useState('')
  const [loading, setLoading] = useState(false)

  const generateDiagram = async () => {
    setMermaidCode('')
    setLoading(true)

    await streamText(
      '/api/flow-diagram',
      { project_path: project.project_path },
      (chunk) => setMermaidCode((prev) => prev + chunk),
      () => setLoading(false),
      (err) => { setLoading(false); setMermaidCode(`Error: ${err}`) }
    )
  }

  if (!project) return null

  return (
    <div className="fade-in space-y-4">
      <button
        onClick={generateDiagram}
        disabled={loading}
        className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:opacity-90 disabled:opacity-40 py-3 rounded-xl text-sm font-semibold transition-opacity shadow-lg shadow-cyan-500/20"
      >
        {loading ? '📊 Generating Diagram…' : '📊 Generate Flow Diagram'}
      </button>

      {(mermaidCode || loading) && (
        <div className="rounded-2xl border border-cyan-500/20 bg-black/30 overflow-hidden fade-in">
          <div className="flex items-center gap-2 px-5 py-3 border-b border-cyan-500/10 bg-cyan-500/5">
            <span className={`w-2 h-2 rounded-full ${loading ? 'bg-cyan-400 animate-pulse' : 'bg-cyan-400'}`} />
            <span className="text-xs font-mono text-gray-400">
              {loading ? 'generating…' : 'mermaid diagram'}
            </span>
          </div>
          <div className="p-5 max-h-96 overflow-auto bg-white/[0.01]">
            {mermaidCode.includes('Error:') ? (
              <p className="text-red-400 text-sm">{mermaidCode}</p>
            ) : (
              <>
                <pre className="text-cyan-300 text-xs whitespace-pre-wrap break-words font-mono leading-relaxed">
                  {mermaidCode}
                  {loading && (
                    <span className="inline-block w-0.5 h-4 bg-cyan-400 ml-0.5 cursor-blink align-middle" />
                  )}
                </pre>
                {!loading && mermaidCode && (
                  <div className="mt-3 p-3 bg-blue-500/10 border border-blue-500/20 rounded text-xs text-blue-300">
                    💡 Copy this code to{' '}
                    <a href="https://mermaid.live" target="_blank" rel="noreferrer" className="underline">
                      mermaid.live
                    </a>{' '}
                    to visualize
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
