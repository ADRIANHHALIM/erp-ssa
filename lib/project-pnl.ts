import prisma from '@/lib/prisma';

export interface ProjectPnlRow {
  projectId: string; projectCode: string; projectName: string; rabBudget: number;
  committedPoCosts: number; paidPoCosts: number; baseSalaryAllocation: number;
  attendanceAllowance: number; overtimePay: number; approvedExpenses: number;
  manpowerCost: number; actualCost: number; billedAmount: number; cashIn: number;
  grossMargin: number; grossMarginPct: number;
}

export async function getProjectPnl() {
  const projects = await prisma.project.findMany({
    include: {
      boqHeaders: { orderBy: { version: 'desc' }, take: 1, select: { grandTotalWithTax: true, grandTotal: true } },
      purchaseOrders: { select: { amount: true, status: true } },
      employees: { include: { payslips: { where: { payrollRun: { status: { in: ['FINALIZED', 'DISPATCHED'] } } }, select: { grossSalary: true, attendanceAllowance: true, overtimePay: true } } } },
      expenseClaims: { where: { status: { in: ['APPROVED', 'PAID'] } }, select: { amount: true } },
      billingMilestones: { select: { amount: true, status: true } },
    },
    orderBy: { code: 'asc' },
  });
  const rows: ProjectPnlRow[] = projects.map((project) => {
    const rabBudget = Number(project.boqHeaders[0]?.grandTotalWithTax ?? project.boqHeaders[0]?.grandTotal ?? 0);
    const committedPoCosts = project.purchaseOrders.filter((po) => po.status !== 'PAID').reduce((sum, po) => sum + Number(po.amount), 0);
    const paidPoCosts = project.purchaseOrders.filter((po) => po.status === 'PAID').reduce((sum, po) => sum + Number(po.amount), 0);
    const allowance = project.employees.flatMap((employee) => employee.payslips).reduce((sum, slip) => sum + Number(slip.attendanceAllowance), 0);
    const overtimePay = project.employees.flatMap((employee) => employee.payslips).reduce((sum, slip) => sum + Number(slip.overtimePay), 0);
    const gross = project.employees.flatMap((employee) => employee.payslips).reduce((sum, slip) => sum + Number(slip.grossSalary), 0);
    const baseSalaryAllocation = Math.max(0, gross - allowance - overtimePay);
    const manpowerCost = baseSalaryAllocation + allowance + overtimePay;
    const approvedExpenses = project.expenseClaims.reduce((sum, claim) => sum + Number(claim.amount), 0);
    const actualCost = committedPoCosts + paidPoCosts + manpowerCost + approvedExpenses;
    const billedAmount = project.billingMilestones.reduce((sum, milestone) => sum + Number(milestone.amount), 0);
    const cashIn = project.billingMilestones.filter((milestone) => milestone.status === 'CASH_IN').reduce((sum, milestone) => sum + Number(milestone.amount), 0);
    const grossMargin = rabBudget - actualCost;
    return { projectId: project.id, projectCode: project.code, projectName: project.name, rabBudget, committedPoCosts, paidPoCosts, baseSalaryAllocation, attendanceAllowance: allowance, overtimePay, approvedExpenses, manpowerCost, actualCost, billedAmount, cashIn, grossMargin, grossMarginPct: rabBudget > 0 ? (grossMargin / rabBudget) * 100 : 0 };
  });
  return { projects: rows, totals: rows.reduce((total, row) => ({ rabBudget: total.rabBudget + row.rabBudget, committedPoCosts: total.committedPoCosts + row.committedPoCosts, paidPoCosts: total.paidPoCosts + row.paidPoCosts, manpowerCost: total.manpowerCost + row.manpowerCost, approvedExpenses: total.approvedExpenses + row.approvedExpenses, actualCost: total.actualCost + row.actualCost, billedAmount: total.billedAmount + row.billedAmount, cashIn: total.cashIn + row.cashIn, grossMargin: total.grossMargin + row.grossMargin }), { rabBudget: 0, committedPoCosts: 0, paidPoCosts: 0, manpowerCost: 0, approvedExpenses: 0, actualCost: 0, billedAmount: 0, cashIn: 0, grossMargin: 0 }) };
}
