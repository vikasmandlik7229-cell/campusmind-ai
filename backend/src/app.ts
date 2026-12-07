import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { authRouter } from "./routes/auth.routes";
import { assistantRouter } from "./routes/assistant.routes";
import { studentRouter } from "./routes/student.routes";
import { libraryRouter } from "./routes/library.routes";
import { booksRouter } from "./routes/books.routes";
import { noticesRouter } from "./routes/notices.routes";
import { documentsRouter } from "./routes/documents.routes";
import { notificationsRouter } from "./routes/notifications.routes";
import { timetableRouter } from "./routes/timetable.routes";
import { departmentsRouter } from "./routes/departments.routes";
import { adminRouter } from "./routes/admin.routes";
import { facultyRouter } from "./routes/faculty.routes";
import { attendanceRouter } from "./routes/attendance.routes";
import { assignmentsRouter } from "./routes/assignments.routes";
import { examsRouter } from "./routes/exams.routes";

export const app = express();

// `credentials: true` + an explicit origin (not "*") are both required for the browser to
// accept and send the httpOnly auth cookie across the frontend's and backend's ports.
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || env.frontendOrigins.includes(origin)) callback(null, true);
      else callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/auth", authRouter);
app.use("/assistant", assistantRouter);
app.use("/student", studentRouter);
app.use("/library", libraryRouter);
app.use("/books", booksRouter);
app.use("/notices", noticesRouter);
app.use("/documents", documentsRouter);
app.use("/notifications", notificationsRouter);
app.use("/timetable", timetableRouter);
app.use("/departments", departmentsRouter);
app.use("/admin", adminRouter);
app.use("/faculty", facultyRouter);
app.use("/attendance", attendanceRouter);
app.use("/assignments", assignmentsRouter);
app.use("/exams", examsRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});
