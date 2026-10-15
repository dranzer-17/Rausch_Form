'use client';

// The dashboard UI was written for routes at "/". In this app it lives under
// /crm-dashboard, so links, the router and the pathname are re-based here.
import NextLink from 'next/link';
import { usePathname as useNextPathname, useRouter as useNextRouter } from 'next/navigation';
import { ComponentProps, useMemo } from 'react';

export { useSearchParams } from 'next/navigation';

export const DASHBOARD_BASE = '/crm-dashboard';

export function withBase<T>(href: T): T {
  if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//') || href.startsWith(DASHBOARD_BASE)) return href;
  return (href === '/' ? DASHBOARD_BASE : DASHBOARD_BASE + href) as T;
}

export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink {...props} href={withBase(props.href)} />;
}

export function usePathname(): string {
  const path = useNextPathname() || '/';
  const inner = path.startsWith(DASHBOARD_BASE) ? path.slice(DASHBOARD_BASE.length) : path;
  return inner || '/';
}

export function useRouter() {
  const router = useNextRouter();
  return useMemo(() => ({
    ...router,
    push: (href: string, options?: Parameters<typeof router.push>[1]) => router.push(withBase(href), options),
    replace: (href: string, options?: Parameters<typeof router.replace>[1]) => router.replace(withBase(href), options),
    prefetch: (href: string) => router.prefetch(withBase(href)),
  }), [router]);
}
