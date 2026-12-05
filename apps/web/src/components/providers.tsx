"use client";
import { ThemeProvider } from "next-themes";
import { Tooltip } from "radix-ui";
import { Suspense, type ReactNode } from "react";
import { CommandPalette } from "./command-palette";
import { RouteProgress } from "./route-progress";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <Tooltip.Provider>
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        {children}
        <CommandPalette />
      </Tooltip.Provider>
    </ThemeProvider>
  );
}
