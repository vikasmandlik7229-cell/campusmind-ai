import bcrypt from "bcryptjs";
import { prisma } from "../db/prisma";

const DEMO_PASSWORD = "password123";

interface StudentSeed {
  email: string;
  name: string;
  departmentId: string;
  year: number;
  semester: number;
  section: string;
  rollNumber: string;
  libraryCardId: string;
  facultyId: string | null;
  facultyName: string;
  subjects: string[];
  /** Attendance records are marked ABSENT every Nth session (lower = worse attendance). */
  absentEveryNth: number;
}

async function seedStudent(seed: StudentSeed) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const user = await prisma.user.upsert({
    where: { email: seed.email },
    update: {},
    create: { email: seed.email, passwordHash, name: seed.name, role: "STUDENT" },
  });

  const profile = await prisma.studentProfile.upsert({
    where: { userId: user.id },
    update: {},
    create: {
      userId: user.id,
      departmentId: seed.departmentId,
      year: seed.year,
      semester: seed.semester,
      section: seed.section,
      rollNumber: seed.rollNumber,
      libraryCardId: seed.libraryCardId,
    },
  });

  // Timetable: Mon–Fri (1–5), rotating subjects. Shared per dept/year/sem/section, so only seed once.
  const existingTimetable = await prisma.timetableEntry.count({
    where: { departmentId: seed.departmentId, year: seed.year, semester: seed.semester, section: seed.section },
  });
  if (existingTimetable === 0) {
    for (let day = 1; day <= 5; day++) {
      for (let slot = 0; slot < 3; slot++) {
        const startHour = 9 + slot * 2;
        await prisma.timetableEntry.create({
          data: {
            departmentId: seed.departmentId,
            year: seed.year,
            semester: seed.semester,
            section: seed.section,
            dayOfWeek: day,
            startTime: `${String(startHour).padStart(2, "0")}:00`,
            endTime: `${String(startHour + 1).padStart(2, "0")}:00`,
            subject: seed.subjects[(day + slot) % seed.subjects.length],
            facultyId: seed.facultyId,
            facultyName: seed.facultyName,
            room: `Room ${100 + slot}`,
          },
        });
      }
    }
  }

  // Attendance: last 20 sessions, marked absent every Nth session.
  await prisma.attendanceRecord.deleteMany({ where: { studentId: profile.id } });
  for (let i = 0; i < 20; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    await prisma.attendanceRecord.create({
      data: {
        studentId: profile.id,
        date,
        subject: seed.subjects[i % seed.subjects.length],
        status: i % seed.absentEveryNth === 0 ? "ABSENT" : "PRESENT",
      },
    });
  }

  return { user, profile };
}

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const cse = await prisma.department.upsert({
    where: { code: "CSE" },
    update: {},
    create: { name: "Computer Science", code: "CSE" },
  });
  const ece = await prisma.department.upsert({
    where: { code: "ECE" },
    update: {},
    create: { name: "Electronics", code: "ECE" },
  });
  for (const dept of [
    { name: "Artificial Intelligence & Data Science", code: "AIDS" },
    { name: "Mechanical Engineering", code: "MECH" },
    { name: "Electrical Engineering", code: "EEE" },
    { name: "Civil Engineering", code: "CIVIL" },
    { name: "Other", code: "OTHER" },
  ]) {
    await prisma.department.upsert({ where: { code: dept.code }, update: {}, create: dept });
  }

  const admin = await prisma.user.upsert({
    where: { email: "admin@campusmind.edu" },
    update: {},
    create: { email: "admin@campusmind.edu", passwordHash, name: "Admin User", role: "ADMIN" },
  });

  const librarianUser = await prisma.user.upsert({
    where: { email: "librarian@campusmind.edu" },
    update: {},
    create: { email: "librarian@campusmind.edu", passwordHash, name: "Lena Librarian", role: "LIBRARIAN" },
  });
  await prisma.librarianProfile.upsert({
    where: { userId: librarianUser.id },
    update: {},
    create: { userId: librarianUser.id },
  });

  const facultyUser = await prisma.user.upsert({
    where: { email: "faculty@campusmind.edu" },
    update: {},
    create: { email: "faculty@campusmind.edu", passwordHash, name: "Dr. Fiona Faculty", role: "FACULTY" },
  });
  const facultyProfile = await prisma.facultyProfile.upsert({
    where: { userId: facultyUser.id },
    update: {},
    create: { userId: facultyUser.id, departmentId: cse.id, designation: "Associate Professor" },
  });

  // Three students across different departments/years, with deliberately different attendance
  // levels (85% / 75% borderline / 55% below threshold) so personalization and eligibility
  // rules can be tested against more than one profile.
  const { profile: samProfile } = await seedStudent({
    email: "student@campusmind.edu",
    name: "Sam Student",
    departmentId: cse.id,
    year: 3,
    semester: 5,
    section: "A",
    rollNumber: "CSE2023001",
    libraryCardId: "LIB-CSE-0001",
    facultyId: facultyProfile.id,
    facultyName: facultyUser.name,
    subjects: ["Database Management Systems", "Operating Systems", "Computer Networks", "Software Engineering"],
    absentEveryNth: 7, // ~85% present
  });

  const { profile: priyaProfile } = await seedStudent({
    email: "priya@campusmind.edu",
    name: "Priya Mehta",
    departmentId: ece.id,
    year: 2,
    semester: 3,
    section: "A",
    rollNumber: "ECE2024002",
    libraryCardId: "LIB-ECE-0002",
    facultyId: null,
    facultyName: "Prof. Elena Chen",
    subjects: ["Analog Electronics", "Signals and Systems", "Digital Communication", "Microprocessors"],
    absentEveryNth: 4, // ~75% present, borderline exam eligibility
  });

  const { profile: arjunProfile } = await seedStudent({
    email: "arjun@campusmind.edu",
    name: "Arjun Rao",
    departmentId: cse.id,
    year: 1,
    semester: 1,
    section: "B",
    rollNumber: "CSE2025003",
    libraryCardId: "LIB-CSE-0003",
    facultyId: facultyProfile.id,
    facultyName: facultyUser.name,
    subjects: ["Engineering Mathematics", "Programming Fundamentals", "Digital Logic Design", "Engineering Physics"],
    absentEveryNth: 3, // ~65% present, below exam eligibility threshold
  });

  // Backfill facultyId on any timetable rows left over from before that column existed (the
  // per-cohort create block above only runs once, so a re-seed wouldn't otherwise touch them).
  await prisma.timetableEntry.updateMany({
    where: { facultyName: facultyUser.name, facultyId: null },
    data: { facultyId: facultyProfile.id },
  });

  const seedNotices = [
    {
      title: "Mid-semester exam hall tickets available",
      body: "Download your hall ticket from the student dashboard before the exam date.",
      category: "EXAM" as const,
      authorId: facultyUser.id,
      departmentId: cse.id,
    },
    {
      title: "Annual Tech Fest — Registrations Open",
      body: "Register your team for the annual tech fest happening next month.",
      category: "EVENTS" as const,
      authorId: admin.id,
      departmentId: null,
    },
    {
      title: "Library renovation — reading hall closed this weekend",
      body: "The second-floor reading hall will be closed for renovation this Saturday and Sunday.",
      category: "LIBRARY" as const,
      authorId: librarianUser.id,
      departmentId: null,
    },
  ];
  // Notice has no unique constraint on title, so re-running the seed would otherwise duplicate
  // these rows every time — clear the known seed titles first to keep this idempotent.
  await prisma.notice.deleteMany({ where: { title: { in: seedNotices.map((n) => n.title) } } });
  await prisma.notice.createMany({ data: seedNotices });

  const inDays = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d;
  };
  const seedAssignments = [
    {
      title: "ER Diagram for Library Management System",
      description: "Design and submit a normalized ER diagram covering books, members and loans.",
      departmentId: cse.id,
      year: 3,
      semester: 5,
      dueDate: inDays(5),
      facultyId: facultyUser.id,
    },
    {
      title: "Process Scheduling Simulation Report",
      description: "Compare FCFS, SJF and Round Robin scheduling on a sample workload and report findings.",
      departmentId: cse.id,
      year: 3,
      semester: 5,
      dueDate: inDays(12),
      facultyId: facultyUser.id,
    },
    {
      title: "Amplifier Circuit Lab Writeup",
      description: "Submit your lab writeup for the common-emitter amplifier circuit experiment.",
      departmentId: ece.id,
      year: 2,
      semester: 3,
      dueDate: inDays(8),
      facultyId: facultyUser.id,
    },
  ];
  // Assignment has no unique constraint on title either — same idempotent delete-then-recreate pattern.
  await prisma.assignment.deleteMany({ where: { title: { in: seedAssignments.map((a) => a.title) } } });
  await prisma.assignment.createMany({ data: seedAssignments });

  async function seedBookWithCopies(opts: {
    isbn: string;
    title: string;
    author: string;
    category: string;
    copyCount: number;
  }) {
    const book = await prisma.book.upsert({
      where: { isbn: opts.isbn },
      update: {},
      create: { isbn: opts.isbn, title: opts.title, author: opts.author, category: opts.category },
    });

    const existingCopies = await prisma.bookCopy.count({ where: { bookId: book.id } });
    for (let i = existingCopies + 1; i <= opts.copyCount; i++) {
      await prisma.bookCopy.create({ data: { bookId: book.id, copyNumber: `C-${String(i).padStart(3, "0")}` } });
    }

    return book;
  }

  async function issueAvailableCopy(bookId: string, studentId: string, dueInDays: number) {
    const existing = await prisma.bookIssue.findFirst({
      where: { studentId, status: "ISSUED", bookCopy: { bookId } },
    });
    if (existing) return;

    const availableCopy = await prisma.bookCopy.findFirst({ where: { bookId, status: "AVAILABLE" } });
    if (!availableCopy) return;

    await prisma.bookCopy.update({ where: { id: availableCopy.id }, data: { status: "ISSUED" } });
    await prisma.bookIssue.create({ data: { bookCopyId: availableCopy.id, studentId, dueDate: inDays(dueInDays) } });
  }

  // Three books covering different demo states: partially available, fully checked out (so
  // reservations have something to demonstrate against), and one with returned history.
  const pragProgrammer = await seedBookWithCopies({
    isbn: "978-0135957059",
    title: "The Pragmatic Programmer",
    author: "David Thomas, Andrew Hunt",
    category: "Computer Science",
    copyCount: 3,
  });
  const cleanCode = await seedBookWithCopies({
    isbn: "978-0132350884",
    title: "Clean Code",
    author: "Robert C. Martin",
    category: "Computer Science",
    copyCount: 1,
  });
  const sicp = await seedBookWithCopies({
    isbn: "978-0262510875",
    title: "Structure and Interpretation of Computer Programs",
    author: "Harold Abelson, Gerald Jay Sussman",
    category: "Computer Science",
    copyCount: 2,
  });

  await issueAvailableCopy(pragProgrammer.id, samProfile.id, 14);
  await issueAvailableCopy(cleanCode.id, arjunProfile.id, 10); // this is the book's only copy — now fully checked out

  const existingReservation = await prisma.bookReservation.findFirst({
    where: { bookId: cleanCode.id, studentId: priyaProfile.id, status: "PENDING" },
  });
  if (!existingReservation) {
    await prisma.bookReservation.create({ data: { bookId: cleanCode.id, studentId: priyaProfile.id } });
  }

  // A past returned loan, so "My Library" has borrowing history to show.
  const existingReturnedIssue = await prisma.bookIssue.findFirst({
    where: { studentId: samProfile.id, status: "RETURNED", bookCopy: { bookId: sicp.id } },
  });
  if (!existingReturnedIssue) {
    const sicpCopy = await prisma.bookCopy.findFirst({ where: { bookId: sicp.id, status: "AVAILABLE" } });
    if (sicpCopy) {
      await prisma.bookIssue.create({
        data: {
          bookCopyId: sicpCopy.id,
          studentId: samProfile.id,
          issueDate: inDays(-30),
          dueDate: inDays(-16),
          returnDate: inDays(-20),
          status: "RETURNED",
        },
      });
    }
  }

  // A spread of past library visits across the last 14 days so the analytics dashboard has real
  // visitor-trend, peak-hour and most-active-student data to chart, rather than empty charts.
  const visitStudents = [samProfile, priyaProfile, arjunProfile];
  await prisma.libraryVisit.deleteMany({ where: { studentId: { in: visitStudents.map((s) => s.id) } } });
  for (let dayOffset = 13; dayOffset >= 0; dayOffset--) {
    for (let s = 0; s < visitStudents.length; s++) {
      if ((dayOffset + s) % 3 === 0) continue; // not every student visits every day
      const day = inDays(-dayOffset);
      const hour = 10 + ((dayOffset * 3 + s * 5) % 9); // spread across 10:00–18:00
      const entryTime = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, (s * 17) % 60);
      const durationMinutes = 30 + ((dayOffset * 7 + s * 11) % 90);
      const exitTime = new Date(entryTime.getTime() + durationMinutes * 60_000);
      await prisma.libraryVisit.create({
        data: { studentId: visitStudents[s].id, entryTime, exitTime, durationMinutes },
      });
    }
  }

  console.log("Seed complete. Demo accounts (all use password: %s):", DEMO_PASSWORD);
  console.log("  admin@campusmind.edu, faculty@campusmind.edu, librarian@campusmind.edu");
  console.log("  student@campusmind.edu (CSE Y3, ~85% attendance)");
  console.log("  priya@campusmind.edu (ECE Y2, ~75% attendance — borderline exam eligibility)");
  console.log("  arjun@campusmind.edu (CSE Y1, ~65% attendance — below exam eligibility)");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
