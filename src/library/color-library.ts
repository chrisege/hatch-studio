/**
 * @file Normalizes and stores saved colors with cross-tab updates and a session-only fallback.
 */

import { useEffect, useState } from 'react'

export type SavedColor = { name: string; hex: string }
export const colorLibraryKey = 'hatch-studio.color-library.v1'
export const colorNameLimit = 40

/** Normalizes valid six-digit color text to a lowercase hex string with a leading hash. */
export function normalizeHex(value: string): string | null {
  const hex = value.trim()
  return /^#?[0-9a-f]{6}$/i.test(hex) ? `#${hex.replace(/^#/, '').toLowerCase()}` : null
}

/** Reads browser storage defensively and retains the first valid entry for each hex value. */
export function readColors(source: string | null): SavedColor[] {
  try {
    const data: unknown = JSON.parse(source ?? '[]')
    if (!Array.isArray(data)) return []
    const byHex = new Map<string, SavedColor>()
    for (const entry of data) {
      if (typeof entry?.name !== 'string' || typeof entry.hex !== 'string') continue
      const name = entry.name.trim()
      const hex = normalizeHex(entry.hex)
      if (name && name.length <= colorNameLimit && hex && !byHex.has(hex)) byHex.set(hex, { name, hex })
    }
    return [...byHex.values()]
  } catch {
    return []
  }
}

/**
 * Shares normalized swatches across editor components and synchronizes storage changes from
 * other tabs.
 */
export function useColorLibrary() {
  const [colors, setColors] = useState(() => {
    try { return readColors(localStorage.getItem(colorLibraryKey)) } catch { return [] }
  })
  const [sessionOnly, setSessionOnly] = useState(false)

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== colorLibraryKey && event.key !== null) return
      setColors(readColors(event.newValue))
      setSessionOnly(false)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function edit(update: (colors: SavedColor[]) => SavedColor[]) {
    let next = update(colors)
    try {
      if (!sessionOnly) next = update(readColors(localStorage.getItem(colorLibraryKey)))
      localStorage.setItem(colorLibraryKey, JSON.stringify(next))
      setSessionOnly(false)
    } catch {
      setSessionOnly(true)
    }
    setColors(next)
  }

  function save(name: string, value: string) {
    const cleanName = name.trim()
    const hex = normalizeHex(value)
    if (!cleanName || cleanName.length > colorNameLimit || !hex) return
    edit(current => current.some(color => color.hex === hex)
      ? current.map(color => color.hex === hex ? { name: cleanName, hex } : color)
      : [...current, { name: cleanName, hex }])
  }

  function add(values: string[]) {
    edit(current => {
      const byHex = new Map(current.map(color => [color.hex, color]))
      for (const value of values) {
        const hex = normalizeHex(value)
        if (hex && !byHex.has(hex)) byHex.set(hex, { name: hex, hex })
      }
      return [...byHex.values()]
    })
  }

  function remove(hex: string) {
    edit(current => current.filter(color => color.hex !== hex))
  }

  return { colors, sessionOnly, add, save, remove }
}
