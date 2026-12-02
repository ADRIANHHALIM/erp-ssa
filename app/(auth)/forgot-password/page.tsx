'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Alert, BrandLogo, Button, Card, Field, Input } from '@/components/ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--ssa-canvas)] text-[var(--ssa-ink)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-4">
        <Link
          href="/login"
          className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-[var(--ssa-orange-text)] hover:underline"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Back to Sign In</span>
        </Link>

        <Card className="p-6 sm:p-8">
          <div className="mb-5 pb-4 border-b border-[var(--ssa-border)] flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold text-[var(--ssa-ink)]">Reset Password</h1>
              <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                Enter your corporate email to request a password reset.
              </p>
            </div>
            <BrandLogo size="sm" showWordmark={false} />
          </div>

          {!sent ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSent(true);
              }}
              className="space-y-4"
            >
              <Field id="reset-email" label="Corporate Email">
                <Input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@ptssa.co.id"
                  required
                />
              </Field>
              <Button type="submit" variant="primary" size="lg" fullWidth>
                Send Reset Link
              </Button>
            </form>
          ) : (
            <Alert variant="success">
              <p className="font-semibold">Reset request recorded</p>
              <p className="text-xs mt-0.5">
                If {email} is registered, password recovery instructions will be sent to your inbox.
              </p>
            </Alert>
          )}
        </Card>
      </div>
    </div>
  );
}
