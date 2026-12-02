'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { Alert, BrandLogo, Button, Card, Field, Input } from '@/components/ui';
import { DemoPortalGrid, PORTAL_ACCOUNT_PASSWORD } from './components/DemoPortalGrid';

export function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (targetEmail: string, targetPassword: string) => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }

      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Unable to reach authentication service.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLogin(email, password);
  };

  const handleAccountSelect = (accountEmail: string) => {
    setEmail(accountEmail);
    setPassword(PORTAL_ACCOUNT_PASSWORD);
    void performLogin(accountEmail, PORTAL_ACCOUNT_PASSWORD);
  };

  return (
    <div className="min-h-screen bg-[var(--ssa-canvas)] text-[var(--ssa-ink)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl">
        <div className="mb-5 rounded-[20px] bg-[var(--ssa-amber)] border-0 shadow-[0_10px_28px_rgba(20,23,26,0.08)] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <BrandLogo size="lg" tone="amber" subtitle="PT Sepuluh Sumber Anugerah" />
          <div className="sm:text-right">
            <h1 className="text-lg font-bold tracking-tight text-[var(--ssa-ink)]">
              EPC Multi-Division Portal
            </h1>
            <p className="text-xs font-mono text-[var(--ssa-ink)]">
              Integrated BoQ, Procurement &amp; Field Operations
            </p>
          </div>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="mb-5 pb-4 border-b border-[var(--ssa-border)]">
            <h2 className="text-lg font-semibold text-[var(--ssa-ink)]">Operator Sign In</h2>
            <p className="text-sm text-[var(--ssa-ink-muted)] mt-0.5">
              Sign in with your PT SSA corporate credentials or select a division account below.
            </p>
          </div>

          {error && (
            <Alert variant="danger" className="mb-5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="email" label="Corporate Email">
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@ptssa.co.id"
                  required
                  disabled={loading}
                />
              </Field>

              <Field id="password" label="Password">
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="pr-12"
                    required
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-ink)] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff size={18} aria-hidden="true" />
                    ) : (
                      <Eye size={18} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </Field>
            </div>

            <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
              <LogIn size={18} aria-hidden="true" />
              <span>{loading ? 'Verifying Session...' : 'Sign In to Portal'}</span>
            </Button>
          </form>

          <DemoPortalGrid loading={loading} onSelectAccount={handleAccountSelect} />
        </Card>
      </div>
    </div>
  );
}
