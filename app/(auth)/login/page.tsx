'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, LogIn, HardHat, AlertCircle } from 'lucide-react';

const PORTAL_ACCOUNT_GROUPS = [
  {
    groupLabel: 'Central Command & Management',
    accounts: [
      { label: 'HR & Central Admin', email: 'hr.admin@ptssa.co.id', code: 'HR_ADMIN' },
      { label: 'Project Director', email: 'director@ptssa.co.id', code: 'DIRECTOR' },
    ],
  },
  {
    groupLabel: 'Engineering Divisions (BoQ Contributors)',
    accounts: [
      { label: 'Civil & Structural', email: 'civil@ptssa.co.id', code: 'ENG_CIVIL' },
      { label: 'Mechanical & Piping', email: 'mechanical@ptssa.co.id', code: 'ENG_MECHANICAL' },
      { label: 'Electrical & E&I', email: 'electrical@ptssa.co.id', code: 'ENG_ELECTRICAL' },
    ],
  },
  {
    groupLabel: 'Commercial & Site Operations',
    accounts: [
      { label: 'Estimator / Cost Ctrl', email: 'estimator@ptssa.co.id', code: 'ESTIMATOR' },
      { label: 'Procurement Lead', email: 'procurement@ptssa.co.id', code: 'PROCUREMENT' },
      { label: 'Site Field Worker', email: 'worker.welder@ptssa.co.id', code: 'WORKER' },
    ],
  },
] as const;

const PORTAL_ACCOUNT_PASSWORD = 'SsaDemo2026!';

export default function LoginPage() {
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
    performLogin(email, password);
  };

  const handleAccountSelect = (accountEmail: string) => {
    setEmail(accountEmail);
    setPassword(PORTAL_ACCOUNT_PASSWORD);
    performLogin(accountEmail, PORTAL_ACCOUNT_PASSWORD);
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#1E242B] flex items-center justify-center p-6">
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center gap-3.5">
          <div className="w-12 h-12 bg-[#1E242B] border border-[#D6D8DC] rounded-lg flex items-center justify-center shrink-0">
            <HardHat className="text-[#C2410C]" size={24} />
          </div>
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
              PT Sepuluh Sumber Anugerah
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-[#1E242B]">
              EPC Multi-Division Portal
            </h1>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-6 sm:p-8 shadow-sm">
          <div className="mb-5 pb-4 border-b border-[#D6D8DC]">
            <h2 className="text-lg font-semibold text-[#1E242B]">Operator Sign In</h2>
            <p className="text-sm text-[#525B66] mt-0.5">
              Sign in with your PT SSA corporate credentials or select one of 8 division portals below.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-700" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-[#1E242B] mb-1.5">
                  Corporate Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@ptssa.co.id"
                  className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3.5 py-2.5 text-sm text-[#1E242B] placeholder:text-[#525B66]/60 focus:border-[#C2410C] outline-none transition-colors"
                  required
                  disabled={loading}
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-[#1E242B] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3.5 py-2.5 pr-12 text-sm text-[#1E242B] placeholder:text-[#525B66]/60 focus:border-[#C2410C] outline-none transition-colors"
                    required
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#525B66] hover:text-[#1E242B] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white font-semibold text-sm rounded-lg px-4 py-2.5 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogIn size={18} />
              <span>{loading ? 'Verifying Session...' : 'Sign In to Portal'}</span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#D6D8DC] space-y-4">
            <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
              8 Division Portal Accounts (Click to Sign In or Enter Credentials)
            </p>

            {PORTAL_ACCOUNT_GROUPS.map((group) => (
              <div key={group.groupLabel}>
                <p className="text-[11px] font-semibold text-[#525B66] mb-1.5">
                  {group.groupLabel}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {group.accounts.map((acct) => (
                    <button
                      key={acct.code}
                      type="button"
                      disabled={loading}
                      onClick={() => handleAccountSelect(acct.email)}
                      className="min-h-[44px] px-3 py-2 text-left rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] hover:border-[#C2410C] hover:bg-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#1E242B] truncate">
                          {acct.label}
                        </span>
                        <span className="text-[10px] font-mono text-[#525B66] shrink-0">
                          {acct.code}
                        </span>
                      </div>
                      <span className="block text-[11px] font-mono text-[#1E242B] truncate mt-1">
                        User: {acct.email}
                      </span>
                      <span className="block text-[11px] font-mono text-[#525B66] truncate">
                        Pass: {PORTAL_ACCOUNT_PASSWORD}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
