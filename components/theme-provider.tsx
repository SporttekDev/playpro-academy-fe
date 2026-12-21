"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import { usePathname } from "next/navigation"

import { isPublicRoute } from "@/lib/routes"

// Dark mode hanya untuk panel internal. Di halaman publik (website marketing,
// login, register) tema selalu dipaksa terang, apapun pilihan user di panel.
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const forcedTheme = isPublicRoute(pathname) ? "light" : undefined

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
      forcedTheme={forcedTheme}
    >
      {children}
    </NextThemesProvider>
  )
}
