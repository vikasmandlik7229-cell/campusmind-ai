import { prisma } from "../db/prisma";

/**
 * Pulls a student's own structured data (attendance, today's timetable, library status,
 * upcoming exams, recent notices) so it can be injected into the AI assistant's prompt alongside
 * retrieved documents. This is what makes answers personalized rather than generic document lookup.
 */
export async function buildStudentContext(userId: string) {
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    include: { department: true, user: true },
  });

  if (!profile) return null;

  const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const changesSince = new Date();
  changesSince.setDate(changesSince.getDate() - 14);

  const [attendanceRecords, todaysClasses, weekClasses, recentChanges, activeIssues, notices, upcomingExamNotices, visitsThisMonth] =
    await Promise.all([
      prisma.attendanceRecord.findMany({ where: { studentId: profile.id } }),
      prisma.timetableEntry.findMany({
        where: {
          departmentId: profile.departmentId,
          year: profile.year,
          semester: profile.semester,
          section: profile.section,
          dayOfWeek: new Date().getDay(),
        },
        orderBy: { startTime: "asc" },
      }),
      // Full week, not just today — lets the assistant answer "what do I have on Friday?" too.
      prisma.timetableEntry.findMany({
        where: {
          departmentId: profile.departmentId,
          year: profile.year,
          semester: profile.semester,
          section: profile.section,
        },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      }),
      // Recent timetable changes for this cohort, so the assistant can mention "your Tuesday OS
      // class moved to Room 203" rather than just stating the current (post-change) schedule.
      prisma.timetableChangeLog.findMany({
        where: {
          departmentId: profile.departmentId,
          year: profile.year,
          semester: profile.semester,
          section: profile.section,
          changedAt: { gte: changesSince },
        },
        orderBy: { changedAt: "desc" },
        take: 10,
      }),
      prisma.bookIssue.findMany({
        where: { studentId: profile.id, status: { in: ["ISSUED", "OVERDUE"] } },
        include: { bookCopy: { include: { book: true } } },
      }),
      prisma.notice.findMany({
        where: { OR: [{ departmentId: profile.departmentId }, { departmentId: null }] },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      // There's no dedicated Exam entity — EXAM-category notices are the closest proxy for
      // "upcoming exams" at this prototype's scope.
      prisma.notice.findMany({
        where: { category: "EXAM", OR: [{ departmentId: profile.departmentId }, { departmentId: null }] },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.libraryVisit.count({
        where: {
          studentId: profile.id,
          entryTime: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
        },
      }),
    ]);

  const present = attendanceRecords.filter((r) => r.status === "PRESENT").length;
  const attendancePercent = attendanceRecords.length > 0 ? Math.round((present / attendanceRecords.length) * 100) : null;

  return {
    name: profile.user.name,
    department: profile.department.name,
    year: profile.year,
    semester: profile.semester,
    section: profile.section,
    rollNumber: profile.rollNumber,
    attendancePercent,
    todaysClasses: todaysClasses.map((c) => ({
      subject: c.subject,
      time: `${c.startTime}-${c.endTime}`,
      faculty: c.facultyName,
      room: c.room,
    })),
    weeklyTimetable: weekClasses.map((c) => ({
      day: DAY_NAMES[c.dayOfWeek],
      subject: c.subject,
      time: `${c.startTime}-${c.endTime}`,
      faculty: c.facultyName,
      room: c.room,
    })),
    recentTimetableChanges: recentChanges.map((c) => ({
      summary: c.summary,
      changedAt: c.changedAt.toISOString().slice(0, 10),
    })),
    issuedBooks: activeIssues.map((i) => ({
      title: i.bookCopy.book.title,
      dueDate: i.dueDate.toISOString().slice(0, 10),
      status: i.status,
    })),
    libraryVisitsThisMonth: visitsThisMonth,
    recentNotices: notices.map((n) => ({ title: n.title, category: n.category, createdAt: n.createdAt.toISOString().slice(0, 10) })),
    upcomingExams: upcomingExamNotices.map((n) => ({ title: n.title, announcedOn: n.createdAt.toISOString().slice(0, 10) })),
  };
}

export type StudentContext = NonNullable<Awaited<ReturnType<typeof buildStudentContext>>>;
