import { cva } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium font-mono tracking-wide transition-colors whitespace-nowrap select-none',
  {
    variants: {
      variant: {
        ok:    'bg-success/10 text-success border-success/20',
        check: 'bg-warning/10 text-warning border-warning/20',
        error: 'bg-destructive/10 text-destructive border-destructive/20',
        info:  'bg-primary/10 text-primary border-primary/20',
        muted: 'bg-muted text-muted-foreground border-border',
      },
    },
    defaultVariants: { variant: 'muted' },
  }
)

export default function StatusBadge({ children, variant = 'muted', className = '' }) {
  return (
    <span className={cn(badgeVariants({ variant }), className)}>
      {children}
    </span>
  )
}

export { badgeVariants }
