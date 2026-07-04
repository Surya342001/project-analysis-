import { useState } from 'react'
import { streamText } from '../utils/stream'

export default function ProjectAnalyzer({ project, onAgentUpdate }) {
  const [output, setOutput] = useState('')
  const [loading, setLoading] = useState(false)
  const [analyzed, setAnalyzed] = useState(false)

  const analyze = async () => {
    setOutput('')
    setAnalyzed(false)
    setLoading(true)
    onAgentUpdate?.({
      title: 'Project Analysis Agent',
      status: 'Reading architecture',
      detail: 'Sampling project files and asking local AI for architecture, risks, and recommendations.',
      active: true,
      activeStep: 1,
      steps: ['Read project files', 'Summarize components', 'Find risks', 'Generate recommendations'],
    })

    await streamText(
      '/api/analyze',
      { project_path: project.project_path },
      (chunk) => setOutput((prev) => prev + chunk),
      () => {
        setLoading(false)
        setAnalyzed(true)
        onAgentUpdate?.({
          title: 'Project Analysis Agent',
          status: 'Analysis complete',
          detail: 'Architecture, risks, code quality notes, and recommendations are ready.',
          active: false,
          activeStep: 4,
          steps: ['Read project files', 'Summarize components', 'Find risks', 'Generate recommendations'],
        })
      },
      (err) => {
        setLoading(false)
        setOutput(`Error: ${err}`)
        onAgentUpdate?.({
          title: 'Project Analysis Agent',
          status: 'Analysis failed',
          detail: err,
          active: false,
          activeStep: 0,
          steps: ['Read project files', 'Summarize components', 'Find risks', 'Generate recommendations'],
        })
      }
    )
  }

  if (!project) return null

  return (
    <div className="fade-in space-y-4">
      <button
        onClick={analyze}
        disabled={loading}
        className="w-full bg-gradient-to-r from-pink-600 to-orange-600 hover:opacity-90 disabled:opacity-40 py-3 rounded-xl text-sm font-semibold transition-opacity shadow-lg shadow-pink-500/20"
      >
        {loading ? '🔍 Analyzing Project…' : '🔍 Analyze Full Project'}
      </button>

      {(output || loading) && (
        <div className="rounded-2xl border border-pink-500/20 bg-black/30 overflow-hidden fade-in">
          <div className="flex items-center gap-2 px-5 py-3 border-b border-pink-500/10 bg-pink-500/5">
            <span className={`w-2 h-2 rounded-full ${loading ? 'bg-pink-400 animate-pulse' : 'bg-emerald-400'}`} />
            <span className="text-xs font-mono text-gray-400">
              {loading ? 'analyzing…' : 'analysis complete'}
            </span>
          </div>
          <div className="max-h-96 overflow-y-auto p-5">
            <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">
              {output}
              {loading && (
                <span className="inline-block w-0.5 h-4 bg-pink-400 ml-0.5 cursor-blink align-middle" />
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
