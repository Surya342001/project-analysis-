import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

const COLORS = {
  root: 0xff4d9d,
  directory: 0x22d3ee,
  file: 0xf97316,
  function: 0xa78bfa,
  component: 0x34d399,
  class: 0xfacc15,
  default: 0x94a3b8,
}

const LAYERS = [
  { key: 'project', label: 'PROJECT', y: 22, color: 0xff4d9d },
  { key: 'directory', label: 'FOLDERS', y: 11, color: 0x22d3ee },
  { key: 'file', label: 'FILES / PAGES', y: -2, color: 0xf97316 },
  { key: 'symbol', label: 'FUNCTIONS / COMPONENTS', y: -15, color: 0xa78bfa },
]

function colorForNode(node) {
  if (node.kind === 'root') return COLORS.root
  if (node.kind === 'directory') return COLORS.directory
  if (node.kind === 'function') return COLORS.function
  if (node.kind === 'component') return COLORS.component
  if (node.kind === 'class') return COLORS.class
  if (node.kind === 'file') return COLORS.file
  return COLORS.default
}

function layerForNode(node) {
  if (node.kind === 'root') return 'project'
  if (node.kind === 'directory') return 'directory'
  if (node.kind === 'file') return 'file'
  return 'symbol'
}

function shortLabel(text, max = 28) {
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max - 1)}...` : text
}

function arrangeGrid(items, y, width = 72, depth = 34) {
  const positions = new Map()
  const count = Math.max(items.length, 1)
  const columns = Math.min(Math.ceil(Math.sqrt(count * 2.1)), 12)
  const rows = Math.ceil(count / columns)
  const xGap = columns <= 1 ? 0 : width / (columns - 1)
  const zGap = rows <= 1 ? 0 : depth / (rows - 1)

  items.forEach((node, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    const x = columns <= 1 ? 0 : -width / 2 + column * xGap
    const z = rows <= 1 ? 0 : -depth / 2 + row * zGap
    positions.set(node.id, new THREE.Vector3(x, y, z))
  })

  return positions
}

function layoutNodes(nodes) {
  const positions = new Map()
  const groups = nodes.reduce((acc, node) => {
    const layer = layerForNode(node)
    acc[layer] = acc[layer] || []
    acc[layer].push(node)
    return acc
  }, {})

  positions.set('project', new THREE.Vector3(0, LAYERS[0].y, 0))

  const directories = [...(groups.directory || [])].sort((a, b) => a.label.localeCompare(b.label))
  const files = [...(groups.file || [])].sort((a, b) => (a.path || a.label).localeCompare(b.path || b.label))
  const symbols = [...(groups.symbol || [])].sort((a, b) => (a.path || '').localeCompare(b.path || '') || a.label.localeCompare(b.label))

  for (const [id, position] of arrangeGrid(directories, LAYERS[1].y, 58, 24)) positions.set(id, position)
  for (const [id, position] of arrangeGrid(files, LAYERS[2].y, 78, 38)) positions.set(id, position)
  for (const [id, position] of arrangeGrid(symbols, LAYERS[3].y, 82, 42)) positions.set(id, position)

  nodes.forEach((node, index) => {
    if (!positions.has(node.id)) {
      const fallbackAngle = (index / Math.max(nodes.length, 1)) * Math.PI * 2
      positions.set(node.id, new THREE.Vector3(Math.cos(fallbackAngle) * 24, -4, Math.sin(fallbackAngle) * 24))
    }
  })

  return positions
}

function drawRoundedRect(context, x, y, width, height, radius) {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.lineTo(x + width - radius, y)
  context.quadraticCurveTo(x + width, y, x + width, y + radius)
  context.lineTo(x + width, y + height - radius)
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  context.lineTo(x + radius, y + height)
  context.quadraticCurveTo(x, y + height, x, y + height - radius)
  context.lineTo(x, y + radius)
  context.quadraticCurveTo(x, y, x + radius, y)
  context.closePath()
}

function createLabelSprite(text, { color = '#e5e7eb', background = 'rgba(5, 5, 11, 0.72)', size = 44, padding = 18 } = {}) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  context.font = `700 ${size}px Inter, Arial, sans-serif`
  const metrics = context.measureText(text)
  const width = Math.ceil(metrics.width + padding * 2)
  const height = Math.ceil(size + padding * 1.6)

  canvas.width = width
  canvas.height = height
  context.font = `700 ${size}px Inter, Arial, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'

  drawRoundedRect(context, 2, 2, width - 4, height - 4, 14)
  context.fillStyle = background
  context.fill()
  context.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  context.lineWidth = 2
  context.stroke()

  context.fillStyle = color
  context.fillText(text, width / 2, height / 2)

  const texture = new THREE.CanvasTexture(canvas)
  texture.minFilter = THREE.LinearFilter
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(width / 18, height / 18, 1)
  return sprite
}

function geometryForNode(node) {
  if (node.kind === 'root') return new THREE.SphereGeometry(3.6, 32, 32)
  if (node.kind === 'directory') return new THREE.BoxGeometry(4.6, 2.4, 3.1)
  if (node.kind === 'file') return new THREE.BoxGeometry(3.2, 4.1, 0.8)
  if (node.kind === 'component') return new THREE.OctahedronGeometry(2.1, 0)
  if (node.kind === 'class') return new THREE.IcosahedronGeometry(2.0, 0)
  return new THREE.SphereGeometry(1.55, 24, 24)
}

function shouldLabelNode(node, index, totals) {
  if (node.kind === 'root' || node.kind === 'directory' || node.kind === 'component' || node.kind === 'class') return true
  if (node.kind === 'file') return totals.file <= 80 || index < 80
  if (node.kind === 'function') return totals.function <= 60 || index < 45
  return false
}

function nodeMeaning(node) {
  if (!node) return ''
  if (node.kind === 'root') return 'This is the uploaded project entry point for the diagram.'
  if (node.kind === 'directory') return 'Folder/module grouping. Files below it belong to this part of the project.'
  if (node.kind === 'file') return 'Source file, page, screen, config, or service file. Click related symbols to see functions inside it.'
  if (node.kind === 'component') return 'UI component detected from the file or exported component name.'
  if (node.kind === 'class') return 'Class detected in code. It may own related behavior or state.'
  if (node.kind === 'function') return 'Function detected in code. This is usually where feature behavior is implemented.'
  return 'Code element detected in the uploaded project.'
}

function getCanvasSize(mount) {
  const parent = mount.parentElement
  const width = mount.clientWidth || parent?.clientWidth || 900
  const height = mount.clientHeight || parent?.clientHeight || 620
  return { width, height }
}

export default function ProjectGraph3D({ project, onAgentUpdate }) {
  const mountRef = useRef(null)
  const sceneRef = useRef(null)
  const graphGroupRef = useRef(null)
  const raycasterRef = useRef(new THREE.Raycaster())
  const mouseRef = useRef(new THREE.Vector2())
  const meshToNodeRef = useRef(new Map())
  const [graph, setGraph] = useState(null)
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const stats = useMemo(() => graph?.stats || null, [graph])
  const readableBuckets = useMemo(() => {
    if (!graph) return null

    const folders = graph.nodes
      .filter((node) => node.kind === 'directory')
      .slice(0, 8)
    const files = graph.nodes
      .filter((node) => node.kind === 'file')
      .sort((a, b) => (b.lines || 0) - (a.lines || 0))
      .slice(0, 8)
    const symbols = graph.nodes
      .filter((node) => ['component', 'function', 'class'].includes(node.kind))
      .slice(0, 10)

    return { folders, files, symbols }
  }, [graph])

  const loadGraph = async () => {
    setLoading(true)
    setError('')
    setGraph(null)
    setSelected(null)
    onAgentUpdate?.({
      title: '3D Architecture Agent',
      status: 'Building readable map',
      detail: 'Indexing folders, files, and functions into clear architecture layers.',
      active: true,
      activeStep: 1,
      steps: ['Read uploaded project', 'Extract symbols', 'Place items into layers', 'Render labeled 3D map'],
    })

    try {
      const response = await fetch('/api/project-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_path: project.project_path, project_id: project.project_id }),
      })

      if (!response.ok) throw new Error(await response.text())
      const data = await response.json()
      setGraph(data)
      setSelected(data.nodes.find((node) => node.kind === 'root') || data.nodes[0] || null)
      onAgentUpdate?.({
        title: '3D Architecture Agent',
        status: 'Readable graph ready',
        detail: `Mapped ${data.nodes.length.toLocaleString()} labeled nodes and ${data.links.length.toLocaleString()} relationships into architecture layers.`,
        active: false,
        activeStep: 4,
        steps: ['Read uploaded project', 'Extract symbols', 'Place items into layers', 'Render labeled 3D map'],
      })
    } catch (err) {
      setError(err.message)
      onAgentUpdate?.({
        title: '3D Architecture Agent',
        status: 'Graph failed',
        detail: err.message,
        active: false,
        activeStep: 0,
        steps: ['Read uploaded project', 'Extract symbols', 'Place items into layers', 'Render labeled 3D map'],
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (project && !graph && !loading) loadGraph()
  }, [project])

  useEffect(() => {
    if (!mountRef.current) return undefined

    const mount = mountRef.current
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x05050b)
    scene.fog = new THREE.Fog(0x05050b, 75, 170)

    const initialSize = getCanvasSize(mount)
    const camera = new THREE.PerspectiveCamera(52, initialSize.width / initialSize.height, 0.1, 1000)
    camera.position.set(0, 20, 96)
    camera.lookAt(0, 1, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(initialSize.width, initialSize.height)
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    mount.appendChild(renderer.domElement)

    const ambient = new THREE.AmbientLight(0xffffff, 0.72)
    scene.add(ambient)

    const pinkLight = new THREE.PointLight(0xff4d9d, 2.6, 170)
    pinkLight.position.set(-42, 42, 42)
    scene.add(pinkLight)

    const cyanLight = new THREE.PointLight(0x22d3ee, 2.5, 155)
    cyanLight.position.set(45, -10, 35)
    scene.add(cyanLight)

    const starsGeometry = new THREE.BufferGeometry()
    const starPositions = []
    for (let i = 0; i < 520; i++) {
      starPositions.push((Math.random() - 0.5) * 210, (Math.random() - 0.5) * 130, (Math.random() - 0.5) * 210)
    }
    starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3))
    const stars = new THREE.Points(starsGeometry, new THREE.PointsMaterial({ color: 0x64748b, size: 0.16, transparent: true, opacity: 0.34 }))
    scene.add(stars)

    const graphGroup = new THREE.Group()
    scene.add(graphGroup)

    sceneRef.current = { scene, camera, renderer, stars }
    graphGroupRef.current = graphGroup

    let frame = 0
    let animationId = 0

    function animate() {
      frame += 0.01
      graphGroup.rotation.y = Math.sin(frame * 0.42) * 0.1
      graphGroup.rotation.x = Math.sin(frame * 0.3) * 0.025
      stars.rotation.y -= 0.00055

      graphGroup.children.forEach((child) => {
        if (child.userData?.pulse) {
          const scale = 1 + Math.sin(frame * 5 + child.userData.seed) * 0.045
          child.scale.setScalar(scale)
        }
      })

      renderer.render(scene, camera)
      animationId = requestAnimationFrame(animate)
    }
    animate()

    const handleResize = () => {
      const size = getCanvasSize(mount)
      camera.aspect = size.width / size.height
      camera.updateProjectionMatrix()
      camera.lookAt(0, 1, 0)
      renderer.setSize(size.width, size.height)
    }

    const resizeObserver = new ResizeObserver(handleResize)
    resizeObserver.observe(mount)
    window.addEventListener('resize', handleResize)
    requestAnimationFrame(handleResize)

    return () => {
      cancelAnimationFrame(animationId)
      resizeObserver.disconnect()
      window.removeEventListener('resize', handleResize)
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
    }
  }, [])

  useEffect(() => {
    const graphGroup = graphGroupRef.current
    if (!graphGroup || !graph) return

    graphGroup.clear()
    meshToNodeRef.current.clear()

    const positions = layoutNodes(graph.nodes)
    const nodeById = new Map(graph.nodes.map((node) => [node.id, node]))
    const totals = graph.nodes.reduce((acc, node) => {
      acc[node.kind] = (acc[node.kind] || 0) + 1
      return acc
    }, {})

    LAYERS.forEach((layer) => {
      const grid = new THREE.GridHelper(92, 18, layer.color, 0x172033)
      grid.position.set(0, layer.y - 2.8, 0)
      grid.material.transparent = true
      grid.material.opacity = 0.12
      graphGroup.add(grid)

      const label = createLabelSprite(layer.label, { color: '#dbeafe', background: 'rgba(8, 13, 24, 0.86)', size: 36 })
      label.position.set(-43, layer.y + 2.2, -24)
      graphGroup.add(label)
    })

    graph.links.forEach((link) => {
      const source = positions.get(link.source)
      const target = positions.get(link.target)
      if (!source || !target) return

      const geometry = new THREE.BufferGeometry().setFromPoints([source, target])
      const material = new THREE.LineBasicMaterial({
        color: link.kind === 'imports' ? 0xfacc15 : 0x38bdf8,
        transparent: true,
        opacity: link.kind === 'imports' ? 0.55 : 0.26,
      })
      graphGroup.add(new THREE.Line(geometry, material))
    })

    graph.nodes.forEach((node, index) => {
      const position = positions.get(node.id)
      if (!position) return

      const geometry = geometryForNode(node)
      const material = new THREE.MeshStandardMaterial({
        color: colorForNode(node),
        emissive: colorForNode(node),
        emissiveIntensity: node.kind === 'root' ? 0.7 : 0.22,
        roughness: 0.44,
        metalness: 0.18,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.copy(position)
      mesh.userData = { nodeId: node.id, pulse: node.kind !== 'file', seed: index }
      graphGroup.add(mesh)
      meshToNodeRef.current.set(mesh, nodeById.get(node.id))

      if (shouldLabelNode(node, index, totals)) {
        const label = createLabelSprite(shortLabel(node.label, node.kind === 'file' ? 24 : 20), {
          color: node.kind === 'file' ? '#fed7aa' : node.kind === 'directory' ? '#a5f3fc' : '#f5f3ff',
          background: node.kind === 'root' ? 'rgba(80, 20, 55, 0.88)' : 'rgba(5, 5, 11, 0.72)',
          size: node.kind === 'root' ? 42 : 28,
          padding: node.kind === 'root' ? 20 : 14,
        })
        label.position.set(position.x, position.y + (node.kind === 'file' ? 4.5 : 3.4), position.z)
        graphGroup.add(label)
      }
    })
  }, [graph])

  const handlePointer = (event) => {
    const sceneState = sceneRef.current
    if (!sceneState || !mountRef.current) return

    const rect = mountRef.current.getBoundingClientRect()
    mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    raycasterRef.current.setFromCamera(mouseRef.current, sceneState.camera)

    const hits = raycasterRef.current.intersectObjects(Array.from(meshToNodeRef.current.keys()))
    if (hits[0]) {
      setSelected(meshToNodeRef.current.get(hits[0].object))
    }
  }

  if (!project) return null

  return (
    <div className="fade-in space-y-4">
      <button
        onClick={loadGraph}
        disabled={loading}
        className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:opacity-90 disabled:opacity-40 py-3 rounded-xl text-sm font-semibold transition-opacity shadow-lg shadow-cyan-500/20"
      >
        {loading ? 'Generating readable 3D map...' : 'Refresh Readable 3D Map'}
      </button>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>
      )}

      {readableBuckets && (
        <section className="grid gap-3 lg:grid-cols-3">
          <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.04] p-4">
            <div className="text-xs uppercase tracking-wider text-cyan-300">How To Read It</div>
            <div className="mt-3 space-y-2 text-sm text-gray-300">
              <p><span className="text-pink-300">Top:</span> uploaded project root.</p>
              <p><span className="text-cyan-300">Second:</span> folders/modules.</p>
              <p><span className="text-orange-300">Third:</span> files, pages, screens, configs.</p>
              <p><span className="text-violet-300">Bottom:</span> functions, classes, components.</p>
            </div>
          </div>

          <div className="rounded-2xl border border-orange-500/20 bg-orange-500/[0.04] p-4">
            <div className="text-xs uppercase tracking-wider text-orange-300">Important Files / Pages</div>
            <div className="mt-3 space-y-2">
              {readableBuckets.files.length === 0 ? (
                <p className="text-sm text-gray-500">No code files detected.</p>
              ) : readableBuckets.files.map((node) => (
                <button
                  key={node.id}
                  onClick={() => setSelected(node)}
                  className="block w-full rounded-lg border border-white/8 bg-black/20 px-3 py-2 text-left text-xs text-gray-300 hover:border-orange-400/40 hover:text-orange-100"
                >
                  <span className="font-semibold">{node.label}</span>
                  {node.lines ? <span className="ml-2 text-gray-600">{node.lines.toLocaleString()} lines</span> : null}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-violet-500/20 bg-violet-500/[0.04] p-4">
            <div className="text-xs uppercase tracking-wider text-violet-300">Detected Logic</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {readableBuckets.symbols.length === 0 ? (
                <p className="text-sm text-gray-500">No functions/components detected.</p>
              ) : readableBuckets.symbols.map((node) => (
                <button
                  key={node.id}
                  onClick={() => setSelected(node)}
                  className="rounded-lg border border-white/8 bg-black/20 px-2.5 py-1.5 text-xs text-gray-300 hover:border-violet-400/40 hover:text-violet-100"
                >
                  {node.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="relative w-full max-w-full overflow-hidden rounded-2xl border border-cyan-500/20 bg-black min-h-[520px] sm:min-h-[640px]">
        <div ref={mountRef} onClick={handlePointer} className="absolute inset-0 cursor-crosshair" />

        <div className="pointer-events-none absolute left-3 right-3 top-3 rounded-xl border border-white/10 bg-black/55 px-4 py-3 backdrop-blur sm:left-4 sm:right-auto">
          <div className="text-xs uppercase tracking-wider text-cyan-300">Readable Architecture Map</div>
          <div className="text-sm text-gray-300 mt-1">
            {stats ? `${stats.fileNodes.toLocaleString()} files, ${stats.symbolNodes.toLocaleString()} functions/classes, ${stats.hiddenFiles.toLocaleString()} folded` : 'Waiting for graph data'}
          </div>
        </div>

        <div className="pointer-events-none absolute right-3 top-24 rounded-xl border border-white/10 bg-black/55 p-3 backdrop-blur sm:right-4 sm:top-4">
          {[
            ['Project', 'bg-pink-400'],
            ['Folder', 'bg-cyan-300'],
            ['File/Page', 'bg-orange-400'],
            ['Component', 'bg-emerald-400'],
            ['Function/Class', 'bg-violet-400'],
          ].map(([label, color]) => (
            <div key={label} className="flex items-center gap-2 text-xs text-gray-300 mb-1 last:mb-0">
              <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
              <span>{label}</span>
            </div>
          ))}
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-xl border border-white/10 bg-black/60 p-3 text-xs text-gray-400 backdrop-blur md:left-4 md:right-auto md:w-80">
          Top layer is the project, then folders, then files/pages, then functions/components. Click any object to inspect it.
        </div>

        {selected && (
          <div className="absolute bottom-3 left-3 right-3 rounded-xl border border-pink-500/20 bg-black/75 p-4 backdrop-blur md:bottom-4 md:left-auto md:right-4 md:w-96">
            <div className="text-xs uppercase tracking-wider text-pink-300">Selected Node</div>
            <div className="text-lg font-semibold text-gray-100 mt-1 break-words">{selected.label}</div>
            <div className="text-xs text-gray-500 mt-1 capitalize">{selected.kind}</div>
            <p className="mt-3 text-xs leading-relaxed text-gray-400">{nodeMeaning(selected)}</p>
            {selected.path && <div className="mt-3 text-xs text-cyan-200 break-words">{selected.path}{selected.line ? `:${selected.line}` : ''}</div>}
            {selected.lines && <div className="mt-2 text-xs text-gray-500">{selected.lines.toLocaleString()} lines</div>}
          </div>
        )}
      </section>
    </div>
  )
}
