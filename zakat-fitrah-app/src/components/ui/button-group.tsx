import * as React from 'react'
import { cn } from '@/lib/utils'

const ButtonGroup = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} role="group" className={cn('inline-flex items-stretch [&>button:not(:first-child)]:-ml-px [&>button:not(:first-child)]:rounded-l-none [&>button:not(:last-child)]:rounded-r-none [&>button:focus-visible]:relative [&>button:focus-visible]:z-10', className)} {...props} />
  )
)
ButtonGroup.displayName = 'ButtonGroup'

export { ButtonGroup }
