// app/dashboard/payroll/page.tsx
'use client';

import React, { useState } from 'react';
import { 
  Wallet, 
  Plus, 
  Search, 
  DollarSign, 
  CheckCircle2, 
  FileText, 
  Calendar, 
  X,
  Printer,
  TrendingUp,
  CreditCard
} from 'lucide-react';

interface PayrollRecord {
  id: string;
  employeeName: string;
  department: string;
  designation: string;
  baseSalary: number;
  allowances: number;
  taxDeduction: number;
  netPay: number;
  status: 'Paid' | 'Processing' | 'Pending Approval';
  payDate: string;
}

const initialPayrolls: PayrollRecord[] = [
  { id: 'PAY-2026-051', employeeName: 'Rahim Khan', department: 'Engineering', designation: 'Chief Technology Officer', baseSalary: 15416.00, allowances: 2000.00, taxDeduction: 3850.00, netPay: 13566.00, status: 'Paid', payDate: '2026-04-30' },
  { id: 'PAY-2026-052', employeeName: 'Sarah Jenkins', department: 'Engineering', designation: 'Lead Systems Architect', baseSalary: 9583.00, allowances: 1200.00, taxDeduction: 2390.00, netPay: 8393.00, status: 'Paid', payDate: '2026-04-30' },
  { id: 'PAY-2026-053', employeeName: 'Michael Chen', department: 'Product', designation: 'Principal Product Manager', baseSalary: 10416.00, allowances: 1500.00, taxDeduction: 2600.00, netPay: 9316.00, status: 'Paid', payDate: '2026-04-30' },
  { id: 'PAY-2026-054', employeeName: 'Emma Watson', department: 'Human Resources', designation: 'HR Director', baseSalary: 7916.00, allowances: 800.00, taxDeduction: 1980.00, netPay: 6736.00, status: 'Pending Approval', payDate: '2026-05-15' },
];

export default function PayrollPage() {
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>(initialPayrolls);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPayslip, setSelectedPayslip] = useState<PayrollRecord | null>(null);
  
  const totalMonthlyPayroll = payrolls.reduce((sum, p) => sum + p.netPay, 0);
  const totalTaxWithheld = payrolls.reduce((sum, p) => sum + p.taxDeduction, 0);

  const filteredPayrolls = payrolls.filter(p => 
    p.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.department.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleRunBatch = () => {
    setPayrolls(payrolls.map(p => ({ ...p, status: 'Paid' as const })));
    alert('✅ Monthly Payroll Batch processed and direct-deposit instructions generated successfully!');
  };

  return (
    <div className="space-y-8 fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-white tracking-tight">Payroll & Staff Compensation</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
              ACH / Direct Deposit
            </span>
          </div>
          <p className="text-zinc-400 text-sm mt-1">
            Automated salary calculations, statutory tax withholdings, benefit deductions & electronic payslips.
          </p>
        </div>

        <button 
          onClick={handleRunBatch}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-medium shadow-[0_0_15px_rgba(16,185,129,0.3)] flex items-center gap-2 transition-all"
        >
          <CreditCard size={16} /> Execute Monthly Payroll Run
        </button>
      </div>

      {/* Payroll Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Total Net Monthly Disbursal</span>
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <DollarSign size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">${totalMonthlyPayroll.toLocaleString('en-US', { minimumFractionDigits: 2 })}</h3>
          <p className="text-xs text-zinc-500 mt-1">Staff net take-home salary</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Tax Withholdings (IRS/Statutory)</span>
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400">
              <FileText size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">${totalTaxWithheld.toLocaleString('en-US', { minimumFractionDigits: 2 })}</h3>
          <p className="text-xs text-zinc-500 mt-1">Ready for quarterly remittance</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Active Salaried Staff</span>
            <span className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400">
              <Wallet size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">{payrolls.length} Employees</h3>
          <p className="text-xs text-emerald-400 mt-1">100% direct deposit wired</p>
        </div>

        <div className="bg-[#0a0a0a] border border-white/[0.05] p-5 rounded-2xl">
          <div className="flex justify-between items-start mb-2">
            <span className="text-xs font-medium text-zinc-400">Next Disbursement Date</span>
            <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
              <Calendar size={16} />
            </span>
          </div>
          <h3 className="text-2xl font-bold text-white">May 31, 2026</h3>
          <p className="text-xs text-zinc-500 mt-1">Standard end-of-month cycle</p>
        </div>
      </div>

      {/* Search & Actions */}
      <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input 
            type="text"
            placeholder="Search employee or department..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-[#0a0a0a] border border-white/[0.08] rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Payroll Table */}
      <div className="bg-[#0a0a0a] border border-white/[0.06] rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] bg-white/[0.02] text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                <th className="py-4 px-6">Payroll Ref</th>
                <th className="py-4 px-6">Employee Details</th>
                <th className="py-4 px-6">Base Salary</th>
                <th className="py-4 px-6">Allowances</th>
                <th className="py-4 px-6">Tax Withholding</th>
                <th className="py-4 px-6 text-right">Net Payout</th>
                <th className="py-4 px-6 text-center">Status</th>
                <th className="py-4 px-6 text-right">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filteredPayrolls.map(p => (
                <tr key={p.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-4 px-6 font-mono text-emerald-400 font-bold">{p.id}</td>
                  <td className="py-4 px-6">
                    <div className="font-semibold text-white">{p.employeeName}</div>
                    <div className="text-xs text-zinc-400">{p.designation} • {p.department}</div>
                  </td>
                  <td className="py-4 px-6 font-mono text-zinc-300">${p.baseSalary.toFixed(2)}</td>
                  <td className="py-4 px-6 font-mono text-emerald-400">+${p.allowances.toFixed(2)}</td>
                  <td className="py-4 px-6 font-mono text-red-400">-${p.taxDeduction.toFixed(2)}</td>
                  <td className="py-4 px-6 text-right font-mono font-bold text-white text-base">
                    ${p.netPay.toFixed(2)}
                  </td>
                  <td className="py-4 px-6 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      p.status === 'Paid' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
                    }`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <button
                      onClick={() => setSelectedPayslip(p)}
                      className="px-3 py-1 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.08] rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5"
                    >
                      <FileText size={12} /> View Payslip
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payslip View Modal */}
      {selectedPayslip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#121214] border border-white/[0.1] rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl relative">
            <button 
              onClick={() => setSelectedPayslip(null)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white"
            >
              <X size={18} />
            </button>

            <div className="border-b border-white/[0.08] pb-4">
              <span className="text-xs font-mono text-emerald-400 font-bold">{selectedPayslip.id}</span>
              <h3 className="text-lg font-bold text-white mt-0.5">Confidential Salary Statement (Payslip)</h3>
              <p className="text-xs text-zinc-400">Disbursement Cycle: {selectedPayslip.payDate}</p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-zinc-500">Employee Name:</span>
                <p className="font-semibold text-white text-sm">{selectedPayslip.employeeName}</p>
              </div>
              <div>
                <span className="text-zinc-500">Department / Role:</span>
                <p className="font-semibold text-white text-sm">{selectedPayslip.department}</p>
              </div>
            </div>

            {/* Earnings and Deductions Breakdowns */}
            <div className="space-y-3 bg-white/[0.02] border border-white/[0.05] rounded-xl p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">Contractual Base Salary</span>
                <span className="text-white font-mono font-medium">${selectedPayslip.baseSalary.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-emerald-400">
                <span>Executive & Housing Allowances</span>
                <span className="font-mono font-medium">+${selectedPayslip.allowances.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-red-400">
                <span>Statutory Income Tax & FICA Withholding</span>
                <span className="font-mono font-medium">-${selectedPayslip.taxDeduction.toFixed(2)}</span>
              </div>
              <div className="pt-2 border-t border-white/[0.08] flex justify-between items-baseline text-sm">
                <span className="font-bold text-white">NET TAKE-HOME DISBURSED:</span>
                <span className="font-bold text-emerald-400 text-lg font-mono">${selectedPayslip.netPay.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex justify-between items-center text-xs text-zinc-500">
              <span>Transfer Mode: Direct Deposit (Bank ACH)</span>
              <span className="text-emerald-400 font-semibold flex items-center gap-1">
                <CheckCircle2 size={12} /> Successfully Settled
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button 
                onClick={() => window.print()}
                className="px-4 py-2 bg-white/[0.04] text-zinc-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Printer size={14} /> Print Statement
              </button>
              <button 
                onClick={() => setSelectedPayslip(null)}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
