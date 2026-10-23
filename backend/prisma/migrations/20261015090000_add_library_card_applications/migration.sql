-- Optional time-bound card fields on StudentProfile (null = unrestricted, today's default)
ALTER TABLE "StudentProfile" ADD COLUMN "mobileNumber" TEXT;
ALTER TABLE "StudentProfile" ADD COLUMN "cardValidUntil" TIMESTAMP(3);

-- CardApplicationStatus enum
CREATE TYPE "CardApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- LibraryCardApplication
CREATE TABLE "LibraryCardApplication" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "mobileNumber" TEXT NOT NULL,
    "photoUrl" TEXT,
    "feeAmount" INTEGER NOT NULL,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "status" "CardApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "validYears" INTEGER,
    "validUntil" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LibraryCardApplication_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LibraryCardApplication_studentId_status_idx" ON "LibraryCardApplication"("studentId", "status");
CREATE INDEX "LibraryCardApplication_status_idx" ON "LibraryCardApplication"("status");

ALTER TABLE "LibraryCardApplication"
  ADD CONSTRAINT "LibraryCardApplication_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
