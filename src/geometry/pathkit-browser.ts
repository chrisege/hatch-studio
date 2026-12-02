/**
 * @file Loads the bundled PathKit WebAssembly once per session and allows retry after a failed
 *       load.
 */

import PathKitInit, { type PathKit } from 'pathkit-wasm'
import wasmUrl from 'pathkit-wasm/bin/pathkit.wasm?url'

let ready: Promise<PathKit> | undefined

export function loadPathKit() {
  ready ??= PathKitInit({ locateFile: () => wasmUrl }).catch(error => {
    ready = undefined
    throw error
  })
  return ready
}
