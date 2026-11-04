import { openOrShareBlob } from "./fileOpen";

// In production NEXT_PUBLIC_API_URL is "/api", proxied same-origin to the Railway backend via
// next.config.js's rewrite (see there for why) — "/auth/login" becomes "/api/auth/login" on the wire.
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "FACULTY" | "LIBRARIAN" | "ADMIN";
}

/** Admin can view any role's pages (oversight); everyone else is confined to their own. */
export function canAccessRolePage(userRole: AuthUser["role"], pageRole: AuthUser["role"]) {
  return userRole === pageRole || userRole === "ADMIN";
}

// The JWT lives only in an httpOnly cookie set by the backend — it's never readable by JS and
// never touches localStorage. Every request below sends `credentials: "include"` so the browser
// attaches that cookie automatically; there is no token for this client to manage.
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  // FormData bodies must NOT get a manual Content-Type — the browser sets its own
  // multipart boundary header, and overriding it would corrupt the upload.
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? `Request to ${path} failed`);
  }

  return res.json() as Promise<T>;
}

export async function login(email: string, password: string) {
  return request<{ user: AuthUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export const PUSH_TOKEN_STORAGE_KEY = "campusmind_push_token";

export async function logout() {
  // Best-effort: stop pushing to this device for the account that's logging out, so a shared
  // device doesn't keep notifying someone who's no longer signed in on it. Never blocks logout.
  try {
    const token = typeof window !== "undefined" ? localStorage.getItem(PUSH_TOKEN_STORAGE_KEY) : null;
    if (token) {
      await unregisterPushToken(token);
      localStorage.removeItem(PUSH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Non-critical.
  }
  await request<{ ok: boolean }>("/auth/logout", { method: "POST" });
}

export async function registerPushToken(token: string) {
  await request<{ ok: boolean }>("/notifications/push-token", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function unregisterPushToken(token: string) {
  await request<{ ok: boolean }>("/notifications/push-token", {
    method: "DELETE",
    body: JSON.stringify({ token }),
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const { user } = await request<{ user: AuthUser }>("/auth/me");
    return user;
  } catch {
    return null;
  }
}

export interface StudentDashboardData {
  name: string;
  department: string;
  year: number;
  semester: number;
  section: string;
  rollNumber: string;
  attendancePercent: number | null;
  todaysClasses: { subject: string; time: string; faculty: string; room: string }[];
  issuedBooks: { title: string; dueDate: string; status: string }[];
  libraryVisitsThisMonth: number;
  recentNotices: { title: string; category: string; createdAt: string }[];
}

export function getStudentDashboard() {
  return request<StudentDashboardData>("/student/dashboard");
}

export interface LibraryCardData {
  name: string;
  rollNumber: string;
  department: string;
  year: number;
  libraryCardId: string;
  hasPhoto: boolean;
  mobileNumber: string | null;
  cardValidUntil: string | null;
}

export function getLibraryCard() {
  return request<LibraryCardData>("/student/library-card");
}

export function getLibraryCardPhotoUrl() {
  return `${API_URL}/student/library-card/photo`;
}

// --- Library card applications (optional time-bound card) ---

export interface MyCardApplicationStatus {
  cardValidUntil: string | null;
  feeAmount: number;
  application: {
    id: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    paid: boolean;
    validUntil: string | null;
    createdAt: string;
  } | null;
}

export function getMyCardApplication() {
  return request<MyCardApplicationStatus>("/library/card-application/mine");
}

export function submitCardApplication(data: FormData) {
  return request<{ application: unknown }>("/library/card-application", { method: "POST", body: data });
}

export interface CardApplication {
  id: string;
  studentName: string;
  rollNumber: string;
  department: string;
  year: number;
  mobileNumber: string;
  photoUrl: string | null;
  feeAmount: number;
  paid: boolean;
  status: "PENDING" | "APPROVED" | "REJECTED";
  validUntil: string | null;
  createdAt: string;
}

export function getCardApplications() {
  return request<{ applications: CardApplication[] }>("/library/card-applications");
}

/** Same-origin in production (proxied via next.config.js), so the browser attaches the session
 * cookie to this <img src> automatically — no separate fetch+blob dance needed. */
export function getCardApplicationPhotoUrl(id: string) {
  return `${API_URL}/library/card-applications/${id}/photo`;
}

export function approveCardApplication(id: string, years: number) {
  return request<{ application: unknown }>(`/library/card-applications/${id}/approve`, {
    method: "POST",
    body: JSON.stringify({ years, markPaid: true }),
  });
}

export function rejectCardApplication(id: string) {
  return request<{ application: unknown }>(`/library/card-applications/${id}/reject`, { method: "POST" });
}

export interface TodayVisit {
  id: string;
  name: string;
  rollNumber: string;
  entryTime: string;
  exitTime: string | null;
  durationMinutes: number | null;
}

export function getTodayVisits() {
  return request<{ visits: TodayVisit[] }>("/library/visits/today");
}

export interface LibraryCardToken {
  token: string;
  expiresInSeconds: number;
}

/** Short-lived signed token (studentId + issuedAt) for the library card's QR code — re-fetch this
 * before it expires rather than reusing a stale one. The QR itself is rendered client-side from
 * this token via the `qrcode` package, not generated by the server. */
export function getLibraryCardToken() {
  return request<LibraryCardToken>("/library/card-token");
}

export interface ScannedStudentInfo {
  studentId: string;
  name: string;
  rollNumber: string;
  department: string;
  year: number;
  section: string;
  hasPhoto: boolean;
  cardValidUntil: string | null;
}

export interface CheckinResult {
  action: "ENTRY" | "EXIT";
  student: string;
  studentInfo: ScannedStudentInfo;
}

/** Librarian/admin only: verifies a scanned library card token and toggles entry/exit. */
export function checkinLibraryCard(token: string) {
  return request<CheckinResult>("/library/checkin", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export function getStudentPhotoUrl(studentId: string) {
  return `${API_URL}/library/students/${studentId}/photo`;
}

export interface ResolvedCard {
  studentId: string;
  name: string;
  rollNumber: string;
  department: string;
  year: number;
  section: string;
  hasPhoto: boolean;
  cardExpired: boolean;
  activeIssues: { issueId: string; title: string; copyNumber: string; dueDate: string; isOverdue: boolean }[];
}

/** Librarian/admin only: identifies the card holder and their current loans, without logging a
 * visit — used by the issue/return scan flow (as opposed to /library/checkin for entry/exit). */
export function resolveLibraryCard(token: string) {
  return request<ResolvedCard>("/library/resolve-card", { method: "POST", body: JSON.stringify({ token }) });
}

export interface LibraryOverviewData {
  booksIssued: number;
  overdueBooks: number;
  visitsThisMonth: number;
  totalHoursThisMonth: string;
  currentReservations: number;
  totalUnpaidFines: number;
  fines: { id: string; amount: number; reason: string; createdAt: string }[];
  issuedBooks: { issueId: string; title: string; dueDate: string; status: string; isOverdue: boolean }[];
  reservations: { id: string; title: string; reservedAt: string; status: string }[];
  borrowingHistory: { title: string; issueDate: string; returnDate: string | null }[];
  recentActivity: { date: string; type: string; duration: string }[];
}

export function getLibraryOverview() {
  return request<LibraryOverviewData>("/student/library-overview");
}

export interface TimetableEntry {
  dayOfWeek: number;
  dayName: string;
  time: string;
  subject: string;
  faculty: string;
  room: string;
}

export function getTimetable() {
  return request<{ entries: TimetableEntry[] }>("/student/timetable");
}

export interface AttendanceData {
  overallPercent: number | null;
  subjects: { subject: string; present: number; total: number; percent: number }[];
  weeklyTrend: { weekStart: string; percent: number }[];
}

export function getAttendance() {
  return request<AttendanceData>("/student/attendance");
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  faculty: string;
  fileUrl: string | null;
}

export function getAssignments() {
  return request<{ assignments: Assignment[] }>("/student/assignments");
}

export async function downloadAssignmentFile(id: string, title: string) {
  const res = await fetch(`${API_URL}/student/assignments/${id}/file`, { credentials: "include" });
  if (!res.ok) throw new Error("Could not download attachment");
  const blob = await res.blob();
  await openOrShareBlob(blob, title);
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  category: string;
  createdAt: string;
}

export function getNotices() {
  return request<{ notices: Notice[] }>("/notices");
}

export interface DocumentSummary {
  id: string;
  title: string;
  category: string;
  createdAt: string;
}

export function getDocuments() {
  return request<{ documents: DocumentSummary[] }>("/documents");
}

export async function openDocument(id: string, title: string) {
  const res = await fetch(`${API_URL}/documents/${id}/file`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("Could not open document");
  const blob = await res.blob();
  await openOrShareBlob(blob, title);
}

export interface ChatResponse {
  answer: string;
  citations: { documentId: string; title: string }[];
}

export function askAssistant(question: string) {
  return request<ChatResponse>("/assistant/ask", {
    method: "POST",
    body: JSON.stringify({ question }),
  });
}

// --- Library catalog (books/copies/issues/reservations) ---

export interface BookCopySummary {
  id: string;
  copyNumber: string;
  status: "AVAILABLE" | "ISSUED" | "LOST" | "DAMAGED";
}

export interface BookSummary {
  id: string;
  isbn: string;
  title: string;
  author: string;
  category: string;
  totalCopies: number;
  availableCopies: number;
  copies: BookCopySummary[];
}

export function searchBooks(q = "") {
  const query = q ? `?q=${encodeURIComponent(q)}` : "";
  return request<{ books: BookSummary[] }>(`/books${query}`);
}

export function createBook(data: { isbn: string; title: string; author: string; category: string; copyCount: number }) {
  return request<{ book: BookSummary }>("/books", { method: "POST", body: JSON.stringify(data) });
}

export function updateBook(id: string, data: Partial<{ title: string; author: string; category: string }>) {
  return request<{ book: BookSummary }>(`/books/${id}`, { method: "PATCH", body: JSON.stringify(data) });
}

export function deleteBook(id: string) {
  return request<{ ok: boolean }>(`/books/${id}`, { method: "DELETE" });
}

export function addBookCopy(bookId: string) {
  return request<{ copy: BookCopySummary }>(`/books/${bookId}/copies`, { method: "POST" });
}

export function updateBookCopyStatus(bookId: string, copyId: string, status: "AVAILABLE" | "LOST" | "DAMAGED") {
  return request<{ copy: BookCopySummary }>(`/books/${bookId}/copies/${copyId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function deleteBookCopy(bookId: string, copyId: string) {
  return request<{ ok: boolean }>(`/books/${bookId}/copies/${copyId}`, { method: "DELETE" });
}

export interface ActiveIssue {
  id: string;
  bookTitle: string;
  copyNumber: string;
  studentName: string;
  rollNumber: string;
  issueDate: string;
  dueDate: string;
  isOverdue: boolean;
}

export function getActiveIssues() {
  return request<{ issues: ActiveIssue[] }>("/books/issues/active");
}

export function issueBook(bookId: string, identify: { rollNumber?: string; token?: string }, dueInDays?: number) {
  return request<{ issue: { id: string; bookTitle: string; copyNumber: string; studentName: string; dueDate: string } }>(
    `/books/${bookId}/issue`,
    { method: "POST", body: JSON.stringify({ ...identify, ...(dueInDays ? { dueInDays } : {}) }) },
  );
}

export function returnBook(issueId: string) {
  return request<{ issue: unknown; fineCharged: number }>(`/books/issues/${issueId}/return`, { method: "POST" });
}

export function reserveBook(bookId: string) {
  return request<{ reservation: unknown }>(`/books/${bookId}/reserve`, { method: "POST" });
}

export function cancelReservation(reservationId: string) {
  return request<{ reservation: unknown }>(`/books/reservations/${reservationId}/cancel`, { method: "POST" });
}

// --- Library analytics ---

export interface LibraryAnalytics {
  totals: {
    visitsToday: number;
    visitsThisMonth: number;
    totalVisits: number;
    avgDurationMinutes: number;
    activeIssues: number;
    overdueIssues: number;
  };
  dailyVisits: { date: string; count: number }[];
  weeklyVisits: { weekStart: string; count: number }[];
  monthlyVisits: { month: string; count: number }[];
  peakHours: { hour: number; count: number }[];
  mostActiveStudents: { name: string; rollNumber: string; count: number }[];
  mostBorrowedBooks: { title: string; count: number }[];
  mostBorrowedCategories: { category: string; count: number }[];
}

export function getLibraryAnalytics() {
  return request<LibraryAnalytics>("/library/analytics");
}

// --- Notifications ---

export type NotificationType =
  | "NOTICE"
  | "EXAM"
  | "ASSIGNMENT"
  | "TIMETABLE"
  | "LIBRARY_DUE"
  | "LIBRARY_AVAILABLE"
  | "ATTENDANCE"
  | "GENERAL";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export function getNotifications() {
  return request<{ notifications: AppNotification[]; unreadCount: number }>("/notifications");
}

export function markNotificationRead(id: string) {
  return request<{ notification: AppNotification }>(`/notifications/${id}/read`, { method: "PATCH" });
}

export function markAllNotificationsRead() {
  return request<{ ok: boolean }>("/notifications/read-all", { method: "PATCH" });
}

// --- Departments ---

export interface Department {
  id: string;
  name: string;
  code: string;
}

export function getDepartments() {
  return request<{ departments: Department[] }>("/departments");
}

export function createDepartment(data: { name: string; code: string }) {
  return request<{ department: Department }>("/departments", { method: "POST", body: JSON.stringify(data) });
}

export function deleteDepartment(id: string) {
  return request<{ ok: boolean }>(`/departments/${id}`, { method: "DELETE" });
}

// --- Notices (create/upload/delete) ---

export function createNotice(data: FormData) {
  return request<{ notice: unknown }>("/notices", { method: "POST", body: data });
}

export function deleteNotice(id: string) {
  return request<{ ok: boolean }>(`/notices/${id}`, { method: "DELETE" });
}

// --- Document upload (admin/faculty) ---

export function uploadDocument(data: FormData) {
  return request<{ documentId: string; chunkCount: number }>("/documents", { method: "POST", body: data });
}

export function getAllDocuments() {
  return request<{
    documents: { id: string; title: string; category: string; departmentId: string | null; accessRole: string | null; createdAt: string }[];
  }>("/documents/admin/all");
}

// --- Timetable (admin/faculty manage) ---

export interface TimetableEntryFull {
  id: string;
  departmentId: string;
  department: Department;
  year: number;
  semester: number;
  section: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  facultyId: string | null;
  facultyName: string;
  room: string;
}

export function getTimetableEntries(filter: { departmentId?: string; year?: number; semester?: number; section?: string }) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filter)) if (v !== undefined) params.set(k, String(v));
  const qs = params.toString();
  return request<{ entries: TimetableEntryFull[] }>(`/timetable${qs ? `?${qs}` : ""}`);
}

export function createTimetableEntry(data: Omit<TimetableEntryFull, "id" | "department" | "facultyName">) {
  return request<{ entry: TimetableEntryFull }>("/timetable", { method: "POST", body: JSON.stringify(data) });
}

export function updateTimetableEntry(id: string, data: Partial<Pick<TimetableEntryFull, "startTime" | "endTime" | "subject" | "facultyId" | "room">>) {
  return request<{ entry: TimetableEntryFull }>(`/timetable/${id}`, { method: "PATCH", body: JSON.stringify(data) });
}

export function deleteTimetableEntry(id: string) {
  return request<{ ok: boolean }>(`/timetable/${id}`, { method: "DELETE" });
}

export interface FacultyOption {
  id: string;
  name: string;
  department: string;
}

export function getFacultyList() {
  return request<{ faculty: FacultyOption[] }>("/admin/faculty-list");
}

// --- Attendance (faculty mark roll call per scheduled class) ---

export interface TodayClass {
  id: string;
  subject: string;
  startTime: string;
  endTime: string;
  room: string;
  department: string;
  year: number;
  semester: number;
  section: string;
  totalStudents: number;
  markedCount: number;
}

export function getTodayClasses(date: string) {
  return request<{ classes: TodayClass[] }>(`/attendance/today-classes?date=${date}`);
}

export interface RosterStudent {
  studentId: string;
  name: string;
  rollNumber: string;
  status: "PRESENT" | "ABSENT";
}

export function getClassRoster(entryId: string, date: string) {
  return request<{ entry: { id: string; subject: string; startTime: string; endTime: string }; students: RosterStudent[] }>(
    `/attendance/classes/${entryId}/roster?date=${date}`,
  );
}

export function markAttendance(entryId: string, date: string, records: { studentId: string; status: "PRESENT" | "ABSENT" }[]) {
  return request<{ ok: boolean; marked: number }>(`/attendance/classes/${entryId}/mark`, {
    method: "POST",
    body: JSON.stringify({ date, records }),
  });
}

// --- Faculty ---

export interface FacultyStudent {
  name: string;
  rollNumber: string;
  year: number;
  semester: number;
  section: string;
  attendancePercent: number | null;
}

export function getFacultyStudents() {
  return request<{ students: FacultyStudent[] }>("/faculty/students");
}

// --- Admin ---

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: AuthUser["role"];
  isBlocked: boolean;
  createdAt: string;
  department: string | null;
  rollNumber: string | null;
}

export function getAdminUsers() {
  return request<{ users: AdminUser[] }>("/admin/users");
}

export function deleteUser(id: string) {
  return request<{ ok: boolean }>(`/admin/users/${id}`, { method: "DELETE" });
}

export interface AdminStudent {
  userId: string;
  name: string;
  email: string;
  rollNumber: string;
  department: string;
  year: number;
  semester: number;
  section: string;
  attendancePercent: number | null;
}

export function getAdminStudents() {
  return request<{ students: AdminStudent[] }>("/admin/students");
}

export interface AdminReports {
  studentCount: number;
  facultyCount: number;
  librarianCount: number;
  departmentCount: number;
  documentCount: number;
  noticeCount: number;
  bookCount: number;
  bookCopyCount: number;
  activeIssueCount: number;
  overdueIssueCount: number;
  totalLibraryVisits: number;
  pendingReservationCount: number;
}

export function getAdminReports() {
  return request<AdminReports>("/admin/reports");
}

export interface RegisterUserInput {
  email: string;
  password: string;
  name: string;
  role: AuthUser["role"];
  departmentId?: string;
  year?: number;
  semester?: number;
  section?: string;
  rollNumber?: string;
  libraryCardId?: string;
  designation?: string;
}

export function registerUser(data: RegisterUserInput) {
  return request<{ user: AuthUser }>("/auth/register", { method: "POST", body: JSON.stringify(data) });
}

// --- Student self-registration (verified against the admin's roll-number roster) ---

export function registerSelf(data: { name: string; email: string; password: string; rollNumber: string }) {
  return request<{ user: AuthUser }>("/auth/register-self", { method: "POST", body: JSON.stringify(data) });
}

// --- Admin: roll-number roster + account blocking ---

export interface RollNumberEntry {
  id: string;
  rollNumber: string;
  department: string;
  year: number;
  semester: number;
  section: string;
  used: boolean;
  createdAt: string;
}

export function getRollNumberRoster() {
  return request<{ entries: RollNumberEntry[] }>("/admin/roll-numbers");
}

export interface BulkRollNumberResult {
  results: { line: string; status: "added" | "skipped"; reason?: string }[];
  added: number;
}

export function bulkAddRollNumbers(lines: string) {
  return request<BulkRollNumberResult>("/admin/roll-numbers/bulk", { method: "POST", body: JSON.stringify({ lines }) });
}

export function deleteRollNumberEntry(id: string) {
  return request<{ ok: boolean }>(`/admin/roll-numbers/${id}`, { method: "DELETE" });
}

export function setUserBlocked(id: string, blocked: boolean) {
  return request<{ user: { id: string; isBlocked: boolean } }>(`/admin/users/${id}/block`, {
    method: "PATCH",
    body: JSON.stringify({ blocked }),
  });
}

// --- Assignments (faculty/admin create & manage) ---

export interface ManagedAssignment {
  id: string;
  title: string;
  description: string;
  department: string;
  year: number;
  semester: number;
  dueDate: string;
  faculty: string;
  fileUrl: string | null;
}

export function getManagedAssignments() {
  return request<{ assignments: ManagedAssignment[] }>("/assignments");
}

export function createAssignment(data: FormData) {
  return request<{ assignment: unknown }>("/assignments", { method: "POST", body: data });
}

export function deleteAssignment(id: string) {
  return request<{ ok: boolean }>(`/assignments/${id}`, { method: "DELETE" });
}

// --- Library fines ---

export interface Fine {
  id: string;
  studentName?: string;
  rollNumber?: string;
  amount: number;
  reason: string;
  paid?: boolean;
  createdAt: string;
}

export function getFines() {
  return request<{ fines: Fine[] }>("/books/fines");
}

export function markFinePaid(id: string) {
  return request<{ fine: unknown }>(`/books/fines/${id}/pay`, { method: "PATCH" });
}

// --- Exams, grades, hall tickets ---

export interface ExamInfo {
  id: string;
  title: string;
  subject: string;
  department: string;
  year: number;
  semester: number;
  examDate: string;
  startTime: string;
  room: string;
}

export function getExams() {
  return request<{ exams: ExamInfo[] }>("/exams");
}

export function createExam(data: {
  title: string;
  subject: string;
  departmentId: string;
  year: number;
  semester: number;
  examDate: string;
  startTime: string;
  room: string;
}) {
  return request<{ exam: ExamInfo }>("/exams", { method: "POST", body: JSON.stringify(data) });
}

export function deleteExam(id: string) {
  return request<{ ok: boolean }>(`/exams/${id}`, { method: "DELETE" });
}

export interface GradeRosterStudent {
  studentId: string;
  name: string;
  rollNumber: string;
  marksObtained: number | null;
  maxMarks: number;
}

export function getGradeRoster(examId: string) {
  return request<{ exam: { id: string; title: string; subject: string }; students: GradeRosterStudent[] }>(
    `/exams/${examId}/grades`,
  );
}

export function saveGrades(examId: string, records: { studentId: string; marksObtained: number; maxMarks: number }[]) {
  return request<{ ok: boolean; saved: number }>(`/exams/${examId}/grades`, {
    method: "POST",
    body: JSON.stringify({ records }),
  });
}

export interface StudentGrade {
  id: string;
  examTitle: string;
  subject: string;
  examDate: string;
  marksObtained: number;
  maxMarks: number;
  percent: number;
}

export function getMyGrades() {
  return request<{ grades: StudentGrade[] }>("/student/grades");
}

/** Downloads the hall ticket PDF client-side (same pattern as openDocument) rather than
 * navigating directly, since the endpoint can 403 with a JSON eligibility error instead of a PDF. */
export async function downloadHallTicket(examId: string, subject: string) {
  const res = await fetch(`${API_URL}/exams/${examId}/hall-ticket`, { credentials: "include" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "Could not generate hall ticket" }));
    throw new Error(body.error ?? "Could not generate hall ticket");
  }
  const blob = await res.blob();
  await openOrShareBlob(blob, `hall-ticket-${subject.replace(/\s+/g, "-")}.pdf`);
}
