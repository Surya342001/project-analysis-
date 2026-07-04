export default function AgentStatus({ agent }) {
  const current = agent || {
    title: 'AI Agent Ready',
    status: 'Idle',
    detail: 'Upload a project, then choose an analysis task.',
    steps: [],
    active: false,
  }

  return (
    <aside className="rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.03] p-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-cyan-300/80">Current AI Agent</div>
          <div className="text-sm font-semibold text-gray-100 mt-1">{current.title}</div>
        </div>
        <span className={`h-2.5 w-2.5 rounded-full ${current.active ? 'bg-cyan-300 animate-pulse' : 'bg-emerald-400'}`} />
      </div>

      <div className="rounded-xl bg-black/25 border border-white/5 p-3">
        <div className="text-xs text-gray-500 mb-1">Status</div>
        <div className="text-sm text-gray-300">{current.status}</div>
        <div className="text-xs text-gray-500 mt-2 leading-relaxed">{current.detail}</div>
      </div>

      {current.steps?.length > 0 && (
        <div className="mt-4 space-y-2">
          {current.steps.map((step, index) => {
            const done = !current.active || index < current.activeStep
            const active = current.active && index === current.activeStep
            return (
              <div key={`${step}-${index}`} className="flex items-start gap-2 text-xs">
                <span className={`mt-1 h-2 w-2 rounded-full ${active ? 'bg-cyan-300 animate-pulse' : done ? 'bg-emerald-400' : 'bg-white/20'}`} />
                <span className={active ? 'text-cyan-200' : done ? 'text-gray-300' : 'text-gray-600'}>{step}</span>
              </div>
            )
          })}
        </div>
      )}
    </aside>
  )
}
