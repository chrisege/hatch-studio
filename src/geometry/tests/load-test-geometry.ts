/**
 * @file Loads PathKit from the installed WebAssembly bytes so tests can run without browser fetch.
 */

import PathKitInit from 'pathkit-wasm'

export const testGeometryFile = Bun.file(new URL('pathkit.wasm', import.meta.resolve('pathkit-wasm')))

export async function loadTestGeometry() {
  return PathKitInit({ wasmBinary: await testGeometryFile.arrayBuffer() })
}
