import { prisma } from "../db/prisma";
import type { NotificationType } from "@prisma/client";
import { sendPush } from "./push";

/** Below this attendance percentage, a student gets an ATTENDANCE notification (same threshold
 * used for exam eligibility elsewhere in the app). Configurable in one place. */
export const ATTENDANCE_THRESHOLD_PERCENT = 75;

async function studentUserIds(where: { departmentId?: string | null; year?: number; semester?: number; section?: string }) {
  const profiles = await prisma.studentProfile.findMany({
    where: {
      ...(where.departmentId !== undefined ? { departmentId: where.departmentId ?? undefined } : {}),
      ...(where.year !== undefined ? { year: where.year } : {}),
      ...(where.semester !== undefined ? { semester: where.semester } : {}),
      ...(where.section !== undefined ? { section: where.section } : {}),
    },
    select: { userId: true },
  });
  return profiles.map((p) => p.userId);
}

/** Has this user already received a notification of this type today? Used to dedupe the
 * periodic checks (due-tomorrow, attendance) so they don't re-fire every time the scheduler runs. */
async function alreadyNotifiedToday(userId: string, type: NotificationType) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const existing = await prisma.notification.findFirst({
    where: { userId, type, createdAt: { gte: startOfDay } },
  });
  return existing !== null;
}

/** Same idea, but scoped to one exact title — used where a user can legitimately get more than
 * one notification of the same type in a day (two different lectures, two different assignments
 * both due tomorrow), so a coarser per-type dedupe would wrongly suppress the second one. */
async function alreadySentToday(userId: string, type: NotificationType, title: string) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const existing = await prisma.notification.findFirst({
    where: { userId, type, title, createdAt: { gte: startOfDay } },
  });
  return existing !== null;
}

/** New notice created — notify every student in its department (or every student, if the notice
 * is college-wide with no department). */
export async function notifyNewNotice(notice: { title: string; category: string; departmentId: string | null }) {
  const userIds =
    notice.departmentId === null
      ? (await prisma.studentProfile.findMany({ select: { userId: true } })).map((p) => p.userId)
      : await studentUserIds({ departmentId: notice.departmentId });

  if (userIds.length === 0) return;

  const title = `New notice: ${notice.title}`;
  const body = `A new ${notice.category.toLowerCase()} notice was posted.`;
  await prisma.notification.createMany({
    data: userIds.map((userId) => ({ userId, type: "NOTICE" as const, title, body })),
  });
  await sendPush(userIds, title, body, { type: "NOTICE" });
}

/** A student self-registered and was auto-verified against the roll-number roster — every admin
 * gets told, since they're the ones who maintain that roster and manage accounts. */
export async function notifyAdminsNewRegistration(student: { name: string; rollNumber: string; department: string }) {
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
  if (admins.length === 0) return;

  const title = `New student registered: ${student.name}`;
  const body = `${student.name} (${student.rollNumber}, ${student.department}) self-registered and was automatically verified against the roll-number roster.`;
  const adminIds = admins.map((a) => a.id);
  await prisma.notification.createMany({
    data: adminIds.map((userId) => ({ userId, type: "GENERAL" as const, title, body })),
  });
  await sendPush(adminIds, title, body, { type: "GENERAL" });
}

/** New assignment posted — notify every student in that department/year/semester. */
export async function notifyNewAssignment(assignment: {
  title: string;
  departmentId: string;
  year: number;
  semester: number;
  dueDate: Date;
}) {
  const userIds = await studentUserIds({
    departmentId: assignment.departmentId,
    year: assignment.year,
    semester: assignment.semester,
  });
  if (userIds.length === 0) return;

  const title = `New assignment: ${assignment.title}`;
  const body = `Due ${assignment.dueDate.toISOString().slice(0, 10)}.`;
  await prisma.notification.createMany({
    data: userIds.map((userId) => ({ userId, type: "ASSIGNMENT" as const, title, body })),
  });
  await sendPush(userIds, title, body, { type: "ASSIGNMENT" });
}

/** A timetable entry was created, changed or removed — notify every student in that cohort. */
export async function notifyTimetableChange(cohort: {
  departmentId: string;
  year: number;
  semester: number;
  section: string;
  summary: string;
}) {
  const userIds = await studentUserIds(cohort);
  if (userIds.length === 0) return;

  const title = "Timetable updated";
  await prisma.notification.createMany({
    data: userIds.map((userId) => ({ userId, type: "TIMETABLE" as const, title, body: cohort.summary })),
  });
  await sendPush(userIds, title, cohort.summary, { type: "TIMETABLE" });
}

/** A book copy was just returned — tell the oldest pending reservation holder (if any) it's
 * available. Does not auto-issue it to them; a librarian still has to act on it. */
export async function notifyReservationAvailable(bookId: string, bookTitle: string) {
  const reservation = await prisma.bookReservation.findFirst({
    where: { bookId, status: "PENDING" },
    orderBy: { reservedAt: "asc" },
    include: { student: true },
  });
  if (!reservation) return;

  const title = "Reserved book now available";
  const body = `"${bookTitle}" is now available — visit the library to check it out before someone else does.`;
  await prisma.notification.create({
    data: { userId: reservation.student.userId, type: "LIBRARY_AVAILABLE", title, body },
  });
  await sendPush([reservation.student.userId], title, body, { type: "LIBRARY_AVAILABLE" });
}

/** Periodic check: any active book loan due tomorrow gets a LIBRARY_DUE notification. */
export async function checkBooksDueTomorrow() {
  const tomorrowStart = new Date();
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  tomorrowStart.setHours(0, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrowStart);
  tomorrowEnd.setHours(23, 59, 59, 999);

  const dueTomorrow = await prisma.bookIssue.findMany({
    where: { status: { not: "RETURNED" }, dueDate: { gte: tomorrowStart, lte: tomorrowEnd } },
    include: { bookCopy: { include: { book: true } }, student: true },
  });

  let created = 0;
  for (const issue of dueTomorrow) {
    const userId = issue.student.userId;
    if (await alreadyNotifiedToday(userId, "LIBRARY_DUE")) continue;
    const title = "Book due tomorrow";
    const body = `"${issue.bookCopy.book.title}" is due tomorrow (${issue.dueDate.toISOString().slice(0, 10)}).`;
    await prisma.notification.create({ data: { userId, type: "LIBRARY_DUE", title, body } });
    await sendPush([userId], title, body, { type: "LIBRARY_DUE" });
    created += 1;
  }

  // One digest per librarian, not one per book — a librarian doesn't need ten separate pings.
  if (dueTomorrow.length > 0) {
    const librarians = await prisma.user.findMany({ where: { role: { in: ["LIBRARIAN", "ADMIN"] } }, select: { id: true } });
    const title = "Books due tomorrow";
    const body =
      dueTomorrow.length === 1
        ? `"${dueTomorrow[0].bookCopy.book.title}" is due back tomorrow.`
        : `${dueTomorrow.length} books are due back tomorrow.`;
    for (const librarian of librarians) {
      if (await alreadySentToday(librarian.id, "LIBRARY_DUE", title)) continue;
      await prisma.notification.create({ data: { userId: librarian.id, type: "LIBRARY_DUE", title, body } });
      await sendPush([librarian.id], title, body, { type: "LIBRARY_DUE" });
      created += 1;
    }
  }

  return created;
}

/** Periodic check: any student whose attendance has dropped below the threshold gets an
 * ATTENDANCE notification (deduped to once/day). */
export async function checkAttendanceThresholds() {
  const profiles = await prisma.studentProfile.findMany({ select: { id: true, userId: true } });

  let created = 0;
  for (const profile of profiles) {
    const records = await prisma.attendanceRecord.findMany({ where: { studentId: profile.id } });
    if (records.length === 0) continue;

    const present = records.filter((r) => r.status === "PRESENT").length;
    const percent = Math.round((present / records.length) * 100);
    if (percent >= ATTENDANCE_THRESHOLD_PERCENT) continue;

    if (await alreadyNotifiedToday(profile.userId, "ATTENDANCE")) continue;
    const title = "Attendance below threshold";
    const body = `Your attendance is ${percent}%, below the ${ATTENDANCE_THRESHOLD_PERCENT}% minimum required for exam eligibility.`;
    await prisma.notification.create({ data: { userId: profile.userId, type: "ATTENDANCE", title, body } });
    await sendPush([profile.userId], title, body, { type: "ATTENDANCE" });
    created += 1;
  }
  return created;
}

/** Periodic check: any assignment due tomorrow notifies every student in its cohort (deduped
 * per assignment per day, not just per type — a student can have two assignments due the same
 * day and should hear about both). */
export async function checkAssignmentsDueSoon() {
  const tomorrowStart = new Date();
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  tomorrowStart.setHours(0, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrowStart);
  tomorrowEnd.setHours(23, 59, 59, 999);

  const dueTomorrow = await prisma.assignment.findMany({
    where: { dueDate: { gte: tomorrowStart, lte: tomorrowEnd } },
  });

  let created = 0;
  for (const assignment of dueTomorrow) {
    const title = `Assignment due tomorrow: ${assignment.title}`;
    const userIds = await studentUserIds({
      departmentId: assignment.departmentId,
      year: assignment.year,
      semester: assignment.semester,
    });
    const body = `"${assignment.title}" is due tomorrow.`;
    for (const userId of userIds) {
      if (await alreadySentToday(userId, "ASSIGNMENT", title)) continue;
      await prisma.notification.create({ data: { userId, type: "ASSIGNMENT", title, body } });
      await sendPush([userId], title, body, { type: "ASSIGNMENT" });
      created += 1;
    }
  }
  return created;
}

/** Periodic check (run every few minutes, not the main 30-minute cycle — a 15-minute reminder
 * window needs much finer polling than the due-tomorrow/attendance checks do). Notifies every
 * student in a class's cohort when that class starts within the next 15 minutes. Deduped per
 * class per day via the exact title, so repeated polls inside that 15-minute window don't re-fire
 * it, but two different classes the same day both still get through. */
export async function checkUpcomingLectures() {
  const now = new Date();
  const todaysEntries = await prisma.timetableEntry.findMany({ where: { dayOfWeek: now.getDay() } });

  let created = 0;
  for (const entry of todaysEntries) {
    const [hour, minute] = entry.startTime.split(":").map(Number);
    const classStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);
    const minutesUntil = (classStart.getTime() - now.getTime()) / 60_000;
    if (minutesUntil <= 0 || minutesUntil > 15) continue;

    const title = `Class starting soon: ${entry.subject} (${entry.startTime})`;
    const userIds = await studentUserIds({
      departmentId: entry.departmentId,
      year: entry.year,
      semester: entry.semester,
      section: entry.section,
    });
    const body = `${entry.subject} starts at ${entry.startTime} in ${entry.room}.`;
    for (const userId of userIds) {
      if (await alreadySentToday(userId, "TIMETABLE", title)) continue;
      await prisma.notification.create({ data: { userId, type: "TIMETABLE", title, body } });
      await sendPush([userId], title, body, { type: "TIMETABLE" });
      created += 1;
    }
  }
  return created;
}

/** Runs the slower periodic checks (daily granularity is plenty). Called on backend startup and
 * every 30 minutes thereafter (see index.ts), and available as `npm run notifications:check` for
 * on-demand testing. Lecture reminders run on their own faster interval — see index.ts. */
export async function runPeriodicNotificationChecks() {
  const [dueTomorrow, attendance, assignmentsDue] = await Promise.all([
    checkBooksDueTomorrow(),
    checkAttendanceThresholds(),
    checkAssignmentsDueSoon(),
  ]);
  return { dueTomorrow, attendance, assignmentsDue };
}
