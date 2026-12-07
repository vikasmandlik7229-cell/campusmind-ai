import { app } from "./app";
import { env } from "./config/env";
import { runPeriodicNotificationChecks, checkUpcomingLectures } from "./services/notifications";

const NOTIFICATION_CHECK_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
// A 15-minute reminder window needs much finer polling than the daily-granularity checks above —
// 30 minutes would regularly miss it entirely.
const LECTURE_REMINDER_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

// Bound to all interfaces (not just 127.0.0.1) so a phone on the same WiFi network can reach
// this backend via the laptop's LAN IP, not just from the laptop itself.
app.listen(env.port, "0.0.0.0", () => {
  console.log(`CampusMind AI backend listening on http://0.0.0.0:${env.port}`);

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
