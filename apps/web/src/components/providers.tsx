"use client";
import { ThemeProvider } from "next-themes";
import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";
import { CommandPalette } from "./command-palette";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <Tooltip.Provider>
        {children}
        <CommandPalette />
      </Tooltip.Provider>
    </ThemeProvider>
  );
}
