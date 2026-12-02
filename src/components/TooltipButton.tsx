/**
 * @file Adds accessible tooltips to shared buttons, including disabled actions that need a separate
 *       hover target.
 */

import type { ComponentProps } from 'react'
import { Tooltip } from 'radix-ui'
import { Button } from '@/components/ui/button'

export default function TooltipButton({ title, disabled, ...props }: ComponentProps<typeof Button> & { 'aria-label': string }) {
  const button = <Button {...props} disabled={disabled} />
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        {disabled ? <span className="tooltip-disabled-trigger">{button}</span> : button}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="editor-tooltip" sideOffset={6} collisionPadding={8}>
          {title ?? props['aria-label']}
          <Tooltip.Arrow className="editor-tooltip-arrow" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
