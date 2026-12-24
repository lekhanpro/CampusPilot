import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          "h-10 w-full rounded-md border border-input/80 bg-card/55 px-3 text-sm outline-hidden ring-0 transition placeholder:text-muted-foreground backdrop-blur-xs focus:border-ring focus:ring-2 focus:ring-ring/25",
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = "Input";
