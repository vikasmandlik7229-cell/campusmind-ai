-- Block/unblock support
ALTER TABLE "User" ADD COLUMN "isBlocked" BOOLEAN NOT NULL DEFAULT false;

-- Master roll-number roster for self-registration verification
CREATE TABLE "AllowedRollNumber" (
    "id" TEXT NOT NULL,
    "rollNumber" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "addedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AllowedRollNumber_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AllowedRollNumber_rollNumber_key" ON "AllowedRollNumber"("rollNumber");
CREATE INDEX "AllowedRollNumber_departmentId_idx" ON "AllowedRollNumber"("departmentId");

ALTER TABLE "AllowedRollNumber"
  ADD CONSTRAINT "AllowedRollNumber_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AllowedRollNumber_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
