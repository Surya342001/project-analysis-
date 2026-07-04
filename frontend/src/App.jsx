import { useState } from 'react'
import Header from './components/Header'
import FileUploader from './components/FileUploader'
import ProjectAnalyzer from './components/ProjectAnalyzer'
import BugReport from './components/BugReport'
import ProjectGraph3D from './components/ProjectGraph3D'
import FeatureAgent from './components/FeatureAgent'
import AgentStatus from './components/AgentStatus'

export default function App() {
  const [project, setProject] = useState(null)
  const [activeTab, setActiveTab] = useState('analysis')
  const [agent, setAgent] = useState(null)

  return (
    <div className="min-h-screen bg-[#0a0a12] text-white">
      {/* Background glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-pink-700/8 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-1/4 w-80 h-80 bg-cyan-700/8 rounded-full blur-3xl" />
      </div>

      <div className="relative">
        <Header />

        <main className="max-w-5xl mx-auto px-4 pb-16 pt-8 overflow-hidden">
          {/* File upload section */}
          <div className="mb-8">
            <FileUploader onUpload={setProject} />
          </div>

          {/* Analysis tabs */}
          {project && (
            <>
              <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
                {[
                  { id: 'analysis', label: '🔍 Analysis', icon: 'Analysis' },
                  { id: 'bugs', label: '🐛 Bug Report', icon: 'Bugs' },
                  { id: 'diagram', label: '🧠 3D Graph', icon: 'Graph' },
                  { id: 'agent', label: '🤖 Feature Agent', icon: 'Agent' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-gradient-to-r from-pink-600 to-orange-600 text-white shadow-lg shadow-pink-500/20'
                        : 'bg-white/[0.05] text-gray-400 hover:bg-white/[0.08] hover:text-gray-200 border border-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Content panels */}
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] min-w-0">
                <div className="space-y-4 min-w-0">
                  {activeTab === 'analysis' && <ProjectAnalyzer project={project} onAgentUpdate={setAgent} />}
                  {activeTab === 'bugs' && <BugReport project={project} onAgentUpdate={setAgent} />}
                  {activeTab === 'diagram' && <ProjectGraph3D project={project} onAgentUpdate={setAgent} />}
                  {activeTab === 'agent' && <FeatureAgent project={project} onAgentUpdate={setAgent} />}
                </div>
                <AgentStatus agent={agent} />
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  )
}
