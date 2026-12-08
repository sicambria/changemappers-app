
import * as React from "react"
import { cn } from "@/lib/utils"

const Checkbox = React.forwardRef<
    HTMLInputElement,
    Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
        onCheckedChange?: (checked: boolean) => void
    }
>(({ className, checked, onCheckedChange, ...props }, ref) => {
    // Consumer props spread first so the explicit className/checked/onChange
    // bridge below always wins (a consumer onChange must not silently drop
    // the onCheckedChange boolean contract, and className must merge).
    return (
        <label className="flex items-center space-x-2 cursor-pointer">
            <input
                type="checkbox"
                {...props}
                className={cn("peer h-4 w-4 shrink-0 rounded-sm border border-primary ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 accent-primary", className)}
                ref={ref}
                checked={checked as boolean}
                onChange={(e) => onCheckedChange?.(e.target.checked)}
            />
        </label>
    )
})
Checkbox.displayName = "Checkbox"

export { Checkbox }
