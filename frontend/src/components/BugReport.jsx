import { useState } from 'react'
import { streamText } from '../utils/stream'

export default function BugReport({ project, onAgentUpdate }) {
  const [output, setOutput] = useState('')
  const [loading, setLoading] = useState(false)

  const generateReport = async () => {
    setOutput('')
    setLoading(true)
    onAgentUpdate?.({
      title: 'Bug Hunt Agent',
      status: 'Scanning code',
      detail: 'Checking likely bug sources, security issues, performance smells, and missing tests.',
      active: true,
      activeStep: 1,
      steps: ['Read risky files', 'Check security patterns', 'Review performance', 'Write severity report'],
    })

    await streamText(
      '/api/bug-report',
      { project_path: project.project_path },
      (chunk) => setOutput((prev) => prev + chunk),
      () => {
        setLoading(false)
        onAgentUpdate?.({
          title: 'Bug Hunt Agent',
          status: 'Bug report ready',
          detail: 'Severity-ranked findings are ready for review.',
          active: false,
          activeStep: 4,
          steps: ['Read risky files', 'Check security patterns', 'Review performance', 'Write severity report'],
        })
      },
      (err) => {
        setLoading(false)
        setOutput(`Error: ${err}`)
        onAgentUpdate?.({
          title: 'Bug Hunt Agent',
          status: 'Scan failed',
          detail: err,
          active: false,
          activeStep: 0,
          steps: ['Read risky files', 'Check security patterns', 'Review performance', 'Write severity report'],
        })
      }
    )
  }

  if (!project) return null

  return (
    <div className="fade-in space-y-4">
      <button
        onClick={generateReport}
        disabled={loading}
        className="w-full bg-gradient-to-r from-red-600 to-pink-600 hover:opacity-90 disabled:opacity-40 py-3 rounded-xl text-sm font-semibold transition-opacity shadow-lg shadow-red-500/20"
      >
        {loading ? '🔴 Scanning for Bugs…' : '🐛 Generate Bug Report'}
      </button>

      {(output || loading) && (
        <div className="rounded-2xl border border-red-500/20 bg-black/30 overflow-hidden fade-in">
          <div className="flex items-center gap-2 px-5 py-3 border-b border-red-500/10 bg-red-500/5">
            <span className={`w-2 h-2 rounded-full ${loading ? 'bg-red-400 animate-pulse' : 'bg-yellow-400'}`} />
            <span className="text-xs font-mono text-gray-400">
              {loading ? 'scanning…' : 'report ready'}
            </span>
          </div>
          <div className="max-h-96 overflow-y-auto p-5">
            <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap font-mono">
              {output}
              {loading && (
                <span className="inline-block w-0.5 h-4 bg-red-400 ml-0.5 cursor-blink align-middle" />
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
