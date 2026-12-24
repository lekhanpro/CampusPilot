"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

/** Icon and label are picked by CSS: the prerendered page cannot know which theme the browser will use. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button variant="ghost" size="sm" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} className="gap-2">
      <Moon className="h-4 w-4 dark:hidden" />
      <Sun className="h-4 w-4 not-dark:hidden" />
      <span className="sr-only">Switch to </span>
      <span className="sr-only sm:not-sr-only dark:hidden">Dark</span>
      <span className="sr-only sm:not-sr-only not-dark:hidden">Light</span>
    </Button>
  );
}
