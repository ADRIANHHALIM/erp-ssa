'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { registerUser } from '@/app/actions/auth';
import { Alert, BrandLogo, Button, Card, Field, Input } from '@/components/ui';

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    companyName: '',
    email: '',
    password: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const formDataObj = new FormData();
      Object.entries(formData).forEach(([key, value]) => {
        formDataObj.append(key, value);
      });

      const result = await registerUser(formDataObj);

      if (result?.error) {
        setError(result.error);
      } else if (result?.success) {
        router.push('/login?registered=true');
      }
    } catch {
      setError('A server error occurred during registration.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--ssa-canvas)] text-[var(--ssa-ink)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg space-y-5">
        <div className="rounded-[20px] bg-[var(--ssa-amber)] border-0 shadow-[0_10px_28px_rgba(20,23,26,0.08)] px-5 py-4 flex items-center justify-between gap-3">
          <BrandLogo size="lg" tone="amber" subtitle="Operator Onboarding" />
          <h1 className="text-base font-bold text-[var(--ssa-ink)]">PT SSA Portal</h1>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="mb-5 pb-4 border-b border-[var(--ssa-border)]">
            <h2 className="text-lg font-semibold text-[var(--ssa-ink)]">Create Operator Account</h2>
            <p className="text-sm text-[var(--ssa-ink-muted)] mt-0.5">
              Register corporate credentials for PT SSA EPC Operations Portal.
            </p>
          </div>

          {error && (
            <Alert variant="danger" className="mb-5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field id="reg-first" label="First Name">
                <Input
                  id="reg-first"
                  type="text"
                  value={formData.firstName}
                  onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                  required
                  disabled={loading}
                />
              </Field>
              <Field id="reg-last" label="Last Name">
                <Input
                  id="reg-last"
                  type="text"
                  value={formData.lastName}
                  onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                  required
                  disabled={loading}
                />
              </Field>
            </div>

            <Field id="reg-company" label="Company / Division">
              <Input
                id="reg-company"
                type="text"
                value={formData.companyName}
                onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                required
                disabled={loading}
              />
            </Field>

            <Field id="reg-email" label="Business Email">
              <Input
                id="reg-email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
                disabled={loading}
              />
            </Field>

            <Field id="reg-password" label="Password">
              <Input
                id="reg-password"
                type="password"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required
                disabled={loading}
                minLength={6}
              />
            </Field>

            <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
              <UserPlus size={18} aria-hidden="true" />
              <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
            </Button>
          </form>

          <p className="text-center text-sm text-[var(--ssa-ink-muted)] mt-5">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-[var(--ssa-orange-text)] hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
