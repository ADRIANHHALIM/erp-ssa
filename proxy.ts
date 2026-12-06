import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';

function isPublicApiPath(pathname: string) {
  return pathname === '/api/health' || pathname.startsWith('/api/auth/') ||
    // This handler validates its signed attendance embed token or falls back to a session.
    pathname === '/api/attendance/check-in' ||
    pathname === '/api/system/time' || pathname.startsWith('/api/vendor/invite/') ||
    pathname === '/api/callbacks/n8n';
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/api/') && isPublicApiPath(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (pathname === '/login') {
    if (session) {
      return NextResponse.redirect(new URL(session.role === 'VENDOR' ? '/vendor' : '/dashboard', request.url));
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/dashboard')) {
    if (!session) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (session.role === 'VENDOR') return NextResponse.redirect(new URL('/vendor', request.url));
    return NextResponse.next();
  }

  if (pathname === '/vendor/register' || pathname.startsWith('/vendor/register/')) return NextResponse.next();

  if (pathname === '/vendor' || pathname.startsWith('/vendor/')) {
    if (!session) return NextResponse.redirect(new URL('/login', request.url));
    if (session.role !== 'VENDOR') return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/vendor/:path*', '/api/:path*', '/login'],
};
