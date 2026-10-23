-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- AlterTable
ALTER TABLE "TimetableEntry" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateTable
CREATE TABLE "TimetableChangeLog" (
    "id" TEXT NOT NULL,
    "entryId" TEXT,
    "departmentId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "changeType" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimetableChangeLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TimetableChangeLog_departmentId_year_semester_section_chang_idx" ON "TimetableChangeLog"("departmentId", "year", "semester", "section", "changedAt");

-- AddForeignKey
ALTER TABLE "TimetableChangeLog" ADD CONSTRAINT "TimetableChangeLog_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TimetableEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

