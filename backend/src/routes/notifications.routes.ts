import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { prisma } from "../db/prisma";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get("/", async (req, res) => {
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: req.user!.sub },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.notification.count({ where: { userId: req.user!.sub, read: false } }),
  ]);
  res.json({ notifications, unreadCount });
});

notificationsRouter.patch("/:id/read", async (req, res) => {
  const notification = await prisma.notification.findUnique({ where: { id: req.params.id } });
  if (!notification || notification.userId !== req.user!.sub) {
    return res.status(404).json({ error: "Notification not found" });
  }
  const updated = await prisma.notification.update({ where: { id: notification.id }, data: { read: true } });
  res.json({ notification: updated });
});

notificationsRouter.patch("/read-all", async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user!.sub, read: false }, data: { read: true } });
  res.json({ ok: true });
});

// --- Push token registration (real device push, on top of the in-app list above) ---

notificationsRouter.post("/push-token", async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || token.length === 0) {
    return res.status(400).json({ error: "`token` (string) is required" });
  }

  // A token can belong to only one user at a time — if it was previously registered under a
  // different account on the same device (e.g. logout/login as someone else), move it over
  // instead of leaving a stale row that would push to the wrong person.
  await prisma.pushToken.upsert({
    where: { token },
    update: { userId: req.user!.sub },
    create: { token, userId: req.user!.sub },
  });

  res.json({ ok: true });
});

notificationsRouter.delete("/push-token", async (req, res) => {
  const token = req.body?.token;
  if (typeof token !== "string" || token.length === 0) {
    return res.status(400).json({ error: "`token` (string) is required" });
  }

  await prisma.pushToken.deleteMany({ where: { token, userId: req.user!.sub } });
  res.json({ ok: true });
});
