// lib/routes.ts
// Daftar route publik (website marketing). Dipakai oleh middleware.ts untuk cek akses
// dan oleh ThemeProvider agar dark mode hanya berlaku di panel internal.

// Route yang match EXACT saja
export const PUBLIC_ROUTES = ['/', '/login', '/register', '/class-programs', '/about-us', '/membership-package', '/schedules-booking', '/coach-list', '/gallery-activities'];

// Route yang boleh punya sub-path/dynamic segment (prefix match)
export const PUBLIC_PREFIX_ROUTES = ['/activities'];

export const AUTH_ROUTES = ['/login', '/register'];

export function isPublicRoute(pathname: string) {
    return (
        PUBLIC_ROUTES.some((route) => pathname === route) ||
        PUBLIC_PREFIX_ROUTES.some((route) => pathname.startsWith(route))
    );
}
