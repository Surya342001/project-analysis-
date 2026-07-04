import { useState } from 'react'

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || response.statusText)
  }

  return response.json()
}

export default function FeatureAgent({ project, onAgentUpdate }) {
  const [question, setQuestion] = useState('')
  const [instruction, setInstruction] = useState('')
  const [explaining, setExplaining] = useState(false)
  const [modifying, setModifying] = useState(false)
  const [explanation, setExplanation] = useState(null)
  const [modification, setModification] = useState(null)
  const [error, setError] = useState('')

  const explainFeature = async () => {
    if (!question.trim()) return
    setError('')
    setExplanation(null)
    setExplaining(true)
    onAgentUpdate?.({
      title: 'Feature Trace Agent',
      status: 'Tracing feature',
      detail: `Finding files and functions related to: ${question}`,
      active: true,
      activeStep: 1,
      steps: ['Index files', 'Rank matching symbols', 'Ask local AI to explain', 'Show files and functions'],
    })

    try {
      const data = await postJson('/api/feature-explain', {
        project_path: project.project_path,
        project_id: project.project_id,
        question,
      })
      setExplanation(data)
      onAgentUpdate?.({
        title: 'Feature Trace Agent',
        status: 'Feature mapped',
        detail: `Found ${data.matches.length} relevant files/functions for your question.`,
        active: false,
        activeStep: 4,
        steps: data.steps || ['Index files', 'Rank matching symbols', 'Ask local AI to explain', 'Show files and functions'],
      })
    } catch (err) {
      setError(err.message)
      onAgentUpdate?.({
        title: 'Feature Trace Agent',
        status: 'Trace failed',
        detail: err.message,
        active: false,
        activeStep: 0,
        steps: ['Index files', 'Rank matching symbols', 'Ask local AI to explain', 'Show files and functions'],
      })
    } finally {
      setExplaining(false)
    }
  }

  const modifyProject = async () => {
    if (!instruction.trim()) return
    setError('')
    setModification(null)
    setModifying(true)
    onAgentUpdate?.({
      title: 'Code Modification Agent',
      status: 'Preparing edit',
      detail: `Planning change: ${instruction}`,
      active: true,
      activeStep: 1,
      steps: ['Find relevant files', 'Generate focused change', 'Apply to uploaded copy', 'Prepare export'],
    })

    try {
      const data = await postJson('/api/modify-project', {
        project_path: project.project_path,
        project_id: project.project_id,
        instruction,
      })
      setModification(data)
      onAgentUpdate?.({
        title: 'Code Modification Agent',
        status: data.status === 'applied' ? 'Change applied' : 'Review needed',
        detail: data.summary,
        active: false,
        activeStep: 4,
        steps: ['Find relevant files', 'Generate focused change', 'Apply to uploaded copy', 'Prepare export'],
      })
    } catch (err) {
      setError(err.message)
      onAgentUpdate?.({
        title: 'Code Modification Agent',
        status: 'Modification failed',
        detail: err.message,
        active: false,
        activeStep: 0,
        steps: ['Find relevant files', 'Generate focused change', 'Apply to uploaded copy', 'Prepare export'],
      })
    } finally {
      setModifying(false)
    }
  }

  const exportProject = async () => {
    const response = await fetch('/api/export-project', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_path: project.project_path, project_id: project.project_id }),
    })

    if (!response.ok) {
      setError(await response.text())
      return
    }

    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'projectinspector-export.zip'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  if (!project) return null

  return (
    <div className="fade-in space-y-5">
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.03] p-5">
          <div className="text-sm font-semibold text-cyan-200">Ask how a feature works</div>
          <textarea
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            rows={4}
            placeholder="Example: how is login implemented, which screen handles booking, where is payment validation done..."
            className="mt-3 w-full resize-none rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-sm text-gray-200 placeholder-gray-600 outline-none focus:border-cyan-400/60"
          />
          <button
            onClick={explainFeature}
            disabled={explaining || !question.trim()}
            className="mt-3 w-full rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/10 transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {explaining ? 'Tracing feature...' : 'Show files and functions'}
          </button>
        </div>

        <div className="rounded-2xl border border-pink-500/20 bg-pink-500/[0.03] p-5">
          <div className="text-sm font-semibold text-pink-200">Ask AI to modify the uploaded copy</div>
          <textarea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            rows={4}
            placeholder="Example: change the login button color, add validation to booking form, make dashboard show total users..."
            className="mt-3 w-full resize-none rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-sm text-gray-200 placeholder-gray-600 outline-none focus:border-pink-400/60"
          />
          <button
            onClick={modifyProject}
            disabled={modifying || !instruction.trim()}
            className="mt-3 w-full rounded-xl bg-gradient-to-r from-pink-600 to-orange-600 py-3 text-sm font-semibold text-white shadow-lg shadow-pink-500/10 transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {modifying ? 'Editing uploaded copy...' : 'Modify uploaded copy'}
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>
      )}

      {explanation && (
        <section className="rounded-2xl border border-cyan-500/20 bg-black/25 p-5">
          <div className="text-xs uppercase tracking-wider text-cyan-300">Feature Explanation</div>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-300">{explanation.answer}</p>

          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {explanation.matches.map((match) => (
              <div key={match.file} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <div className="text-sm font-semibold text-gray-100 break-words">{match.file}</div>
                <div className="mt-1 text-xs text-gray-500">match score {match.score}</div>
                {match.symbols?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {match.symbols.slice(0, 8).map((symbol) => (
                      <span key={`${symbol.name}-${symbol.line}`} className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 px-2 py-1 text-xs text-cyan-200">
                        {symbol.kind} {symbol.name}:{symbol.line}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {modification && (
        <section className="rounded-2xl border border-pink-500/20 bg-black/25 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-pink-300">Modification Result</div>
              <p className="mt-2 text-sm leading-relaxed text-gray-300">{modification.summary}</p>
            </div>
            {modification.export_available && (
              <button
                onClick={exportProject}
                className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/20"
              >
                Download changed project
              </button>
            )}
          </div>

          {modification.changed_files?.length > 0 && (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {modification.changed_files.map((change) => (
                <div key={change.file} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="text-sm font-semibold text-gray-100 break-words">{change.file}</div>
                  <div className="mt-2 text-xs leading-relaxed text-gray-500">{change.reason}</div>
                </div>
              ))}
            </div>
          )}

          {modification.raw_response && (
            <pre className="mt-4 max-h-80 overflow-auto rounded-xl border border-white/10 bg-black/40 p-4 text-xs text-gray-300 whitespace-pre-wrap">
              {modification.raw_response}
            </pre>
          )}
        </section>
      )}
    </div>
  )
}
