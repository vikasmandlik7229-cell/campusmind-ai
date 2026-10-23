import { prisma } from "../db/prisma";

/** Both numbers match the library policy document word-for-word, so the AI assistant's answers
 * and the actual enforcement here never drift apart. */
export const FINE_PER_DAY_RUPEES = 2;
export const FINE_BLOCK_THRESHOLD_RUPEES = 100;

export async function getUnpaidFineTotal(studentId: string): Promise<number> {
  const result = await prisma.fine.aggregate({ where: { studentId, paid: false }, _sum: { amount: true } });
  return result._sum.amount ?? 0;
}

/** A student is blocked from issuing/reserving more books if they owe more than the threshold,
 * or currently hold any book past its due date — the latter catches the case where the overdue
 * book hasn't been returned yet, so no Fine row exists for it yet. */
export async function isBlockedFromBorrowing(studentId: string): Promise<{ blocked: boolean; reason?: string }> {
  const [unpaidTotal, overdueIssue] = await Promise.all([
    getUnpaidFineTotal(studentId),
    prisma.bookIssue.findFirst({ where: { studentId, status: { not: "RETURNED" }, dueDate: { lt: new Date() } } }),
  ]);

  if (unpaidTotal > FINE_BLOCK_THRESHOLD_RUPEES) {
    return { blocked: true, reason: `Unpaid fines (₹${unpaidTotal}) exceed the ₹${FINE_BLOCK_THRESHOLD_RUPEES} limit` };
  }
  if (overdueIssue) {
    return { blocked: true, reason: "You have an overdue book — return it before borrowing another" };
  }
  return { blocked: false };
}
