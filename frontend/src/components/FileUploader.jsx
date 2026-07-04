import { useState } from 'react'

const SKIPPED_DIRS = new Set(['.git', 'node_modules', 'venv', '.venv', '__pycache__', 'dist', 'build', '.idea'])

function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

function shouldSkipPath(path) {
  return path.split('/').some((part) => SKIPPED_DIRS.has(part))
}

function readDirectoryEntries(reader) {
  return new Promise((resolve, reject) => {
    const entries = []

    function readBatch() {
      reader.readEntries((batch) => {
        if (!batch.length) {
          resolve(entries)
          return
        }
        entries.push(...batch)
        readBatch()
      }, reject)
    }

    readBatch()
  })
}

async function readEntry(entry, parentPath = '') {
  const entryPath = `${parentPath}${entry.name}`

  if (shouldSkipPath(entryPath)) return []

  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject))
    return [{ file, path: entryPath }]
  }

  if (entry.isDirectory) {
    const entries = await readDirectoryEntries(entry.createReader())
    const nestedFiles = await Promise.all(entries.map((child) => readEntry(child, `${entryPath}/`)))
    return nestedFiles.flat()
  }

  return []
}

export default function FileUploader({ onUpload }) {
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadedProject, setUploadedProject] = useState(null)
  const [progress, setProgress] = useState(null)

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    
    if (e.dataTransfer.items) {
      const entries = Array.from(e.dataTransfer.items)
        .filter((item) => item.kind === 'file')
        .map((item) => item.webkitGetAsEntry?.())
        .filter(Boolean)

      if (entries.length > 0) {
        setUploading(true)
        setProgress({ loaded: 0, total: 0, percent: 0, files: 0, status: 'Scanning folder…' })
        const files = (await Promise.all(entries.map((entry) => readEntry(entry)))).flat()
        uploadFiles(files)
        return
      }
    }

    if (e.dataTransfer.files) {
      uploadFiles(Array.from(e.dataTransfer.files).map((file) => ({ file, path: file.name })))
    }
  }

  const handleChange = (e) => {
    if (e.target.files) {
      uploadFiles(
        Array.from(e.target.files).map((file) => ({
          file,
          path: file.webkitRelativePath || file.name,
        }))
      )
      e.target.value = ''
    }
  }

  const uploadFiles = async (fileList) => {
    const selectedFiles = fileList.filter(({ file, path }) => file && path && !shouldSkipPath(path))

    if (selectedFiles.length === 0) {
      alert('Please select files or a folder')
      setUploading(false)
      setProgress(null)
      return
    }

    setUploading(true)
    setUploadedProject(null)
    const totalBytes = selectedFiles.reduce((sum, { file }) => sum + file.size, 0)
    setProgress({ loaded: 0, total: totalBytes, percent: 0, files: selectedFiles.length, status: 'Preparing upload…' })

    try {
      const formData = new FormData()
      
      for (const { file, path } of selectedFiles) {
        formData.append('files', file, path)
      }

      const data = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest()

        xhr.open('POST', '/api/upload')

        xhr.upload.onloadstart = () => {
          setProgress((prev) => prev && { ...prev, status: 'Uploading files…' })
        }

        xhr.upload.onprogress = (event) => {
          const loaded = event.loaded || 0
          const total = event.lengthComputable ? event.total : totalBytes
          const percent = total ? Math.min(99, Math.round((loaded / total) * 100)) : 0
          setProgress((prev) => prev && { ...prev, loaded, total, percent, status: 'Uploading files…' })
        }

        xhr.onload = () => {
          setProgress((prev) => prev && { ...prev, percent: 100, loaded: prev.total, status: 'Processing project…' })
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText))
            } catch {
              reject(new Error('Invalid server response'))
            }
          } else {
            reject(new Error(xhr.responseText || 'Upload failed'))
          }
        }

        xhr.onerror = () => reject(new Error('Network error during upload'))
        xhr.send(formData)
      })

      setProgress({ loaded: totalBytes, total: totalBytes, percent: 100, files: selectedFiles.length, status: 'Upload complete' })
      setUploadedProject(data)
      onUpload(data)
    } catch (err) {
      alert('Upload failed: ' + err.message)
      setProgress(null)
    } finally {
      setUploading(false)
    }
  }

  if (uploadedProject) {
    return (
      <div className="fade-in p-6 bg-gradient-to-br from-pink-500/10 to-orange-500/10 border border-pink-500/20 rounded-2xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold text-green-400 flex items-center gap-2 mb-1">
              ✅ Project Uploaded
            </div>
            <div className="text-sm text-gray-400">
              Uploaded: {(uploadedProject.uploaded_file_count || uploadedProject.file_count).toLocaleString()} files | Code files: {uploadedProject.file_count.toLocaleString()} | Total Lines: {uploadedProject.structure.total_lines.toLocaleString()}
            </div>
          </div>
          <button
            onClick={() => { setUploadedProject(null); onUpload(null) }}
            className="text-xs text-gray-500 hover:text-gray-300 border border-white/10 px-3 py-1.5 rounded-lg transition-colors"
          >
            Upload Different Project
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      onDragEnter={handleDrag}
      onDragLeave={handleDrag}
      onDragOver={handleDrag}
      onDrop={handleDrop}
      className={`fade-in p-8 rounded-2xl border-2 border-dashed transition-all cursor-pointer ${
        dragActive
          ? 'border-pink-400 bg-pink-500/10'
          : 'border-pink-500/20 bg-white/[0.02] hover:bg-white/[0.04]'
      }`}
    >
      <input
        type="file"
        multiple
        webkitdirectory=""
        mozdirectory=""
        onChange={handleChange}
        disabled={uploading}
        className="hidden"
        id="folder-input"
      />
      <input
        type="file"
        multiple
        accept=".zip"
        onChange={handleChange}
        disabled={uploading}
        className="hidden"
        id="file-input"
      />
      
      <label htmlFor="folder-input" className="flex flex-col items-center gap-3 cursor-pointer">
        <div className="text-5xl">📁</div>
        <div className="text-center">
          <div className="text-lg font-semibold text-gray-200">
            {uploading ? 'Uploading…' : 'Drop your project folder here'}
          </div>
          <div className="text-sm text-gray-500 mt-1">
            or click to select folder (also accepts .zip files)
          </div>
        </div>
      </label>

      {progress && (
        <div className="mt-6 rounded-xl border border-pink-500/20 bg-black/25 p-4 fade-in">
          <div className="flex items-center justify-between gap-4 text-xs text-gray-400 mb-2">
            <span>{progress.status}</span>
            <span className="font-mono text-pink-300">{progress.percent}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-pink-500 to-orange-400 transition-all duration-200"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-4 text-xs text-gray-500">
            <span>{progress.files.toLocaleString()} files selected</span>
            <span>{formatBytes(progress.loaded)} / {formatBytes(progress.total)}</span>
          </div>
        </div>
      )}
    </div>
  )
}
