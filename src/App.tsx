/**
 * @file Installs shared tooltip behavior and mounts the editor with its geometry dependency.
 */

import { Tooltip } from 'radix-ui'
import Editor, { type EditorProps } from './editor/Editor'

export default function App(props: EditorProps) {
  return (
    <Tooltip.Provider delayDuration={300}>
      <Editor {...props} />
    </Tooltip.Provider>
  )
}
