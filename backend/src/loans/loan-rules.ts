// Loan rules from docs/SPEC.md, kept in one place.
export const LOAN_DAYS = 14;
export const MAX_ACTIVE_LOANS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export type LoanStatus = 'ACTIVE' | 'OVERDUE' | 'RETURNED';

interface LoanDates {
  dueDate: Date;
  returnedAt: Date | null;
}

// Calculated when the loan is read, never stored.
export function loanStatus(loan: LoanDates, now = new Date()): LoanStatus {
  if (loan.returnedAt) {
    return 'RETURNED';
  }
  return loan.dueDate < now ? 'OVERDUE' : 'ACTIVE';
}

// Whole days between the due date and the return (or today), 0 if not late.
export function daysLate(loan: LoanDates, now = new Date()): number {
  const end = loan.returnedAt ?? now;
  const late = Math.floor((end.getTime() - loan.dueDate.getTime()) / DAY_MS);
  return Math.max(0, late);
}

export function dueDateFrom(borrowedAt: Date): Date {
  return new Date(borrowedAt.getTime() + LOAN_DAYS * DAY_MS);
}
