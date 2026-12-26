import { describe, expect, it } from 'vitest';
import {
  checkAttendanceConflicts,
  computeInvoiceTotals,
  deriveInvoiceStatus,
  validateDatabaseBackup,
} from '../businessRules';
import { createSeedDatabase } from '../../data/seedData';
import type { AttendanceRecord, PaymentEntry, Programme } from '../../types/domain';

describe('LEO CareCircle business rules', () => {
  it('computes invoice totals accurately with discounts and payments', () => {
    const payments: PaymentEntry[] = [
      { id: '1', refCode: 'PAY-001', date: '2026-12-01', amount: 5000, method: 'UPI (Demo)', note: '', recordedBy: 'Demo' },
      { id: '2', refCode: 'PAY-002', date: '2026-12-05', amount: 2500, method: 'Cash (Demo)', note: '', recordedBy: 'Demo', reversed: true },
    ];
    const totals = computeInvoiceTotals(14500, 500, 1000, payments);
    expect(totals.totalCharge).toBe(14000);
    expect(totals.paidAmount).toBe(5000);
    expect(totals.balance).toBe(9000);
  });

  it('caps discount at gross total so balance is never negative', () => {
    const totals = computeInvoiceTotals(4000, 0, 9999, []);
    expect(totals.totalCharge).toBe(0);
    expect(totals.balance).toBe(0);
  });

  it('derives invoice statuses consistently', () => {
    expect(deriveInvoiceStatus({ status: 'Posted', totalCharge: 1000, paidAmount: 1000, balance: 0, dueDate: '2026-12-01' }, '2026-12-10')).toBe('Paid');
    expect(deriveInvoiceStatus({ status: 'Posted', totalCharge: 1000, paidAmount: 500, balance: 500, dueDate: '2026-12-20' }, '2026-12-10')).toBe('Partially Paid');
    expect(deriveInvoiceStatus({ status: 'Posted', totalCharge: 1000, paidAmount: 0, balance: 1000, dueDate: '2026-12-01' }, '2026-12-10')).toBe('Overdue');
    expect(deriveInvoiceStatus({ status: 'Draft', totalCharge: 1000, paidAmount: 0, balance: 1000, dueDate: '2026-12-01' }, '2026-12-10')).toBe('Draft');
  });

  it('detects duplicate participant check-in, capacity overflow, and staff overlap', () => {
    const programmes: Programme[] = [
      {
        id: 'prg-1', refCode: 'PRG-001', name: 'Test Session', category: 'Sensory Play',
        durationMinutes: 60, groupCapacity: 1, location: 'Room A', branchId: 'br-1',
        staffRoleRequired: 'Support Worker', daysOfWeek: ['Mon'], startTime: '09:00', endTime: '10:00',
        scheduleSummary: 'Mon 09:00', materialsNote: '', leadStaffId: 'st-1', status: 'Active',
        revisions: [], createdAt: '', updatedAt: '',
      },
    ];
    const existing: AttendanceRecord[] = [
      {
        id: 'att-1', refCode: 'ATT-001', participantId: 'p-1', programmeId: 'prg-1', date: '2026-12-26',
        checkInTime: '09:00', checkOutTime: '', attendance: 'Present', supportWorkerId: 'st-1',
        shift: 'Morning (08:30–13:00)', room: 'Room A', handoverNote: '', status: 'Open', createdAt: '', updatedAt: '',
      },
    ];

    const dup = checkAttendanceConflicts(
      { participantId: 'p-1', programmeId: 'prg-1', date: '2026-12-26', checkInTime: '09:10', checkOutTime: '', attendance: 'Present', supportWorkerId: 'st-1', shift: 'Morning (08:30–13:00)', room: 'Room B', handoverNote: '' },
      existing,
      programmes
    );
    expect(dup.some((c) => c.type === 'duplicate_participant' && c.severity === 'error')).toBe(true);
    expect(dup.some((c) => c.type === 'capacity_exceeded' && c.severity === 'warning')).toBe(true);
    expect(dup.some((c) => c.type === 'staff_overlap' && c.severity === 'warning')).toBe(true);
  });

  it('validates clean seed backup and rejects broken references', () => {
    const seed = createSeedDatabase();
    expect(validateDatabaseBackup(seed).valid).toBe(true);

    const broken = structuredClone(seed);
    broken.supportRecords[0].participantId = 'non-existent-id';
    const res = validateDatabaseBackup(broken);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });
});
