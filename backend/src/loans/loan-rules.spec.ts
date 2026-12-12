import { daysLate, dueDateFrom, loanStatus } from './loan-rules';

describe('loan rules', () => {
  const now = new Date('2026-12-12T12:00:00Z');

  it('a loan with a return date is RETURNED', () => {
    const loan = {
      dueDate: new Date('2026-12-01T00:00:00Z'),
      returnedAt: new Date('2026-12-05T00:00:00Z'),
    };
    expect(loanStatus(loan, now)).toBe('RETURNED');
    expect(daysLate(loan, now)).toBe(4);
  });

  it('a loan past its due date is OVERDUE', () => {
    const loan = {
      dueDate: new Date('2026-12-10T12:00:00Z'),
      returnedAt: null,
    };
    expect(loanStatus(loan, now)).toBe('OVERDUE');
    expect(daysLate(loan, now)).toBe(2);
  });

  it('a loan before its due date is ACTIVE and not late', () => {
    const loan = {
      dueDate: new Date('2026-12-20T00:00:00Z'),
      returnedAt: null,
    };
    expect(loanStatus(loan, now)).toBe('ACTIVE');
    expect(daysLate(loan, now)).toBe(0);
  });

  it('the due date is 14 days after borrowing', () => {
    expect(dueDateFrom(now).toISOString()).toBe('2026-12-26T12:00:00.000Z');
  });
});
