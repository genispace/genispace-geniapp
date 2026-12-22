import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from '@genispace/shared-utils'

const buttonVariants = cva(
  "gs-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-action text-action-foreground shadow-sm hover:bg-action-hover active:bg-action-pressed",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-red-700 active:bg-red-800",
        outline:
          "border border-input bg-card text-secondary-foreground hover:bg-muted hover:text-foreground active:bg-accent",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-muted hover:text-foreground active:bg-accent",
        soft: "bg-selection text-selection-foreground hover:bg-primary/15 active:bg-primary/20",
        ghost:
          "bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground active:bg-accent",
        subtle:
          "bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground active:bg-accent",
        link:
          "bg-transparent text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[36px] px-4 py-2",
        sm: "h-[32px] rounded-lg px-3 text-[12px]",
        lg: "h-10 rounded-xl px-8",
        icon: "h-[36px] w-[36px] p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
