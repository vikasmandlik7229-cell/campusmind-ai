import { prisma } from "../db/prisma";
import { runPeriodicNotificationChecks, checkUpcomingLectures } from "../services/notifications";

async function main() {
  const { dueTomorrow, attendance, assignmentsDue } = await runPeriodicNotificationChecks();
  const lectureReminders = await checkUpcomingLectures();
  console.log(
    `Created ${dueTomorrow} due-tomorrow, ${attendance} attendance, ${assignmentsDue} assignment-due, and ${lectureReminders} lecture-reminder notification(s).`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
