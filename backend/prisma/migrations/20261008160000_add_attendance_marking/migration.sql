-- Add facultyId link so timetable entries can be matched to a specific faculty member
ALTER TABLE "TimetableEntry" ADD COLUMN "facultyId" TEXT;

CREATE INDEX "TimetableEntry_facultyId_dayOfWeek_idx" ON "TimetableEntry"("facultyId", "dayOfWeek");

ALTER TABLE "TimetableEntry"
  ADD CONSTRAINT "TimetableEntry_facultyId_fkey"
  FOREIGN KEY ("facultyId") REFERENCES "FacultyProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Link attendance records back to the specific class session they were taken for
ALTER TABLE "AttendanceRecord" ADD COLUMN "timetableEntryId" TEXT;

ALTER TABLE "AttendanceRecord"
  ADD CONSTRAINT "AttendanceRecord_timetableEntryId_fkey"
  FOREIGN KEY ("timetableEntryId") REFERENCES "TimetableEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "AttendanceRecord_studentId_timetableEntryId_date_key"
  ON "AttendanceRecord"("studentId", "timetableEntryId", "date");
