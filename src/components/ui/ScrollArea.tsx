'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export type ScrollAreaProps = React.HTMLAttributes<HTMLDivElement>;

const ScrollArea = React.forwardRef<HTMLDivElement, ScrollAreaProps>(
    ({ className, children, ...props }, ref) => (
        <div
            ref={ref}
            tabIndex={0} // NOSONAR typescript:S6845 — focusable scroll region with visible focus ring; removing it strands keyboard users where content has no focusable child
            className={cn("relative overflow-auto focus:outline-none focus:ring-2 focus:ring-emerald-500", className)}
            {...props}
        >
            <div className="h-full w-full rounded-[inherit]">
                {children}
            </div>
        </div>
    )
);
ScrollArea.displayName = "ScrollArea";

export { ScrollArea };
