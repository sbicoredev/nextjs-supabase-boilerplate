"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect } from "react";

import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { useThemeCustomizerStore } from "~/contexts/theme-context";
import { useCircularTransition } from "~/hooks/use-circular-transition";

type Props = {
  variant?: "outline" | "ghost" | "secondary" | "link";
  size?: "sm" | "lg" | "icon" | "icon-sm";
};

export const DashboardThemeToggle = ({ variant, size }: Props) => {
  const themeMode = useThemeCustomizerStore((s) => s.themeMode);
  const setThemeMode = useThemeCustomizerStore((s) => s.setThemeMode);
  const { trigger } = useCircularTransition(setThemeMode);

  // Applies the stored mode to <html>. In "system" mode it follows the OS, now
  // and on later changes, but keeps "system" as the stored preference.
  useEffect(() => {
    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      root.classList.toggle("dark", isDark);
      root.style.colorScheme = isDark ? "dark" : "light";
    };
    if (themeMode !== "system") {
      apply(themeMode === "dark");
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    apply(mq.matches);
    const handler = (e: MediaQueryListEvent) => apply(e.matches);
    mq.addEventListener("change", handler);
    return () => {
      mq.removeEventListener("change", handler);
    };
  }, [themeMode]);

  return (
    <DropdownMenu>
      <Button
        className="mode-toggle-button"
        render={<DropdownMenuTrigger />}
        size={size}
        variant={variant}
      >
        <Sun className="h-[1.2rem] w-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
        <Moon className="absolute h-[1.2rem] w-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
        <span className="sr-only">Toggle theme</span>
      </Button>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={(e) => trigger(e, "dark")}>
          Dark
        </DropdownMenuItem>
        <DropdownMenuItem onClick={(e) => trigger(e, "light")}>
          Light
        </DropdownMenuItem>
        <DropdownMenuItem onClick={(e) => trigger(e, "system")}>
          System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
