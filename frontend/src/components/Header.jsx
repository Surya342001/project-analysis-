export default function Header() {
  return (
    <header className="relative overflow-hidden border-b border-pink-500/10 bg-[#0a0a12]">
      <div className="absolute -top-32 right-0 w-96 h-96 bg-pink-600/8 blur-3xl rounded-full pointer-events-none" />
      <div className="absolute -top-32 left-1/3 w-80 h-80 bg-cyan-600/5 blur-3xl rounded-full pointer-events-none" />

      <div className="relative max-w-6xl mx-auto px-6 py-12 text-center">
        <div className="inline-flex items-center gap-2 bg-white/5 border border-pink-500/20 rounded-full px-4 py-1.5 text-xs text-gray-400 mb-5 font-mono">
          <span className="w-2 h-2 bg-pink-400 rounded-full animate-pulse" />
          AI-Powered Code Analysis & Debugging
        </div>

        <h1 className="text-6xl md:text-7xl font-black tracking-tight mb-2">
          <span className="bg-gradient-to-r from-pink-400 via-rose-300 to-orange-400 bg-clip-text text-transparent">
            ProjectInspector
          </span>
        </h1>

        <p className="text-lg text-gray-400 font-light tracking-wide max-w-2xl mx-auto">
          Upload your project. Get bug reports, flow diagrams, architecture analysis, and deep code review — all powered by AI.
        </p>
      </div>
    </header>
  )
}
