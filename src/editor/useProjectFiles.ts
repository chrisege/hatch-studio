import { useEffect, useState } from 'react'
import { emptyDocument, exportDocument, parseDocument, sampleDocument, type StudioDocument } from '@/document/document'

const storageKey = 'hatch-studio.project.v2'
const legacyStorageKey = 'hatch-studio.project.v1'
const storageNameKey = 'hatch-studio.name'
const initialName = 'Violet Current'

export function loadProject() {
  try {
    const saved = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyStorageKey)
    if (saved) return parseDocument(saved)
  } catch {
    // Start with the sample if the stored project cannot be read.
  }
  return sampleDocument
}

function loadName() {
  try { return localStorage.getItem(storageNameKey)?.slice(0, 65) || initialName } catch { return initialName }
}

function download(contents: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function useProjectFiles(
  document: StudioDocument,
  replace: (document: StudioDocument) => void,
  edit: (makeNext: (document: StudioDocument) => StudioDocument, fromSlider?: boolean, selection?: string[]) => void,
  returnToArtboard: () => void,
  notify: (message: string) => void,
) {
  const [name, setName] = useState(loadName)
  const [saved, setSaved] = useState(false)
  const filename = (name.trim() || 'Untitled').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase()

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(document))
      localStorage.setItem(storageNameKey, name)
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [document, name])

  function newProject() {
    edit(() => emptyDocument, false, [])
    setName('Untitled')
    returnToArtboard()
  }

  async function openProject(file: File) {
    try {
      const opened = parseDocument(await file.text())
      replace(opened)
      setName(opened.name ?? (file.name.replace(/(?:\.hatch)?\.json$/i, '').replaceAll('-', ' ').slice(0, 65) || 'Untitled'))
      returnToArtboard()
      notify('Project opened')
    } catch (error) {
      notify(error instanceof SyntaxError ? 'Choose a valid Hatch Studio project file.' : (error as Error).message)
    }
  }

  function saveProject() {
    download(JSON.stringify({ ...document, name }, null, 2), `${filename}.hatch.json`, 'application/json')
    notify('Project file downloaded')
  }

  function exportSvg() {
    download(exportDocument(document), `${filename}.svg`, 'image/svg+xml')
    notify('SVG downloaded')
  }

  return { name, setName, saved, newProject, openProject, saveProject, exportSvg }
}
