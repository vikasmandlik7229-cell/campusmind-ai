import { app } from "./app";
import { env } from "./config/env";
import { runPeriodicNotificationChecks, checkUpcomingLectures } from "./services/notifications";

const NOTIFICATION_CHECK_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
// A 15-minute reminder window needs much finer polling than the daily-granularity checks above —
// 30 minutes would regularly miss it entirely.
const LECTURE_REMINDER_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

app.listen(env.port, () => {
  console.log(`CampusMind AI backend listening on http://localhost:${env.port}`);

  runPeriodicNotificationChecks()
    .then(({ dueTomorrow, attendance, assignmentsDue }) =>
      console.log(`[notifications] startup check: ${dueTomorrow} due-tomorrow, ${attendance} attendance, ${assignmentsDue} assignments due`),
    )
    .catch((err) => console.warn("[notifications] startup check failed:", err));

  checkUpcomingLectures().catch((err) => console.warn("[notifications] lecture reminder startup check failed:", err));

  setInterval(() => {
    runPeriodicNotificationChecks().catch((err) => console.warn("[notifications] periodic check failed:", err));
  }, NOTIFICATION_CHECK_INTERVAL_MS);

  setInterval(() => {
    checkUpcomingLectures().catch((err) => console.warn("[notifications] lecture reminder check failed:", err));
  }, LECTURE_REMINDER_INTERVAL_MS);
});
