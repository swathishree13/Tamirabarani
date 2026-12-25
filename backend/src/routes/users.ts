import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { deleteExpiredRecords } from "../lib/notify";
import { requireAuth, requireRole } from "../middleware/auth";

export const userRouter = Router();
userRouter.use(requireAuth);

// Dashboard stats are always computed from live data, never hardcoded.
userRouter.get("/me/stats", async (req, res, next) => {
  try {
    const id = req.user!.id;
    const [reports, liveEvidence, verifiedEvidence, pendingEvidence, unreadNotifications] = await Promise.all([
      prisma.pollutionReport.count({ where: { reporterId: id } }),
      prisma.liveEvidence.count({ where: { volunteerId: id } }),
      prisma.liveEvidence.count({ where: { volunteerId: id, status: "VERIFIED" } }),
      prisma.liveEvidence.count({ where: { volunteerId: id, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      prisma.notification.count({ where: { userId: id, readAt: null } }),
    ]);
    res.json({ reports, liveEvidence, verifiedEvidence, pendingEvidence, unreadNotifications });
  } catch (e) { next(e); }
});

const profileSchema = z.object({ fullName: z.string().trim().min(2).optional(), mobile: z.string().regex(/^[0-9+\-\s]{8,15}$/).optional(),
  district: z.string().optional(), imageUrl: z.string().url().optional() });
userRouter.patch("/me/profile", async (req, res, next) => {
  try {
    const profile = await prisma.profile.update({ where: { userId: req.user!.id }, data: profileSchema.parse(req.body) });
    res.json({ profile });
  } catch (e) { next(e); }
});

userRouter.get("/me/notifications", async (req, res, next) => {
  try { await deleteExpiredRecords(); res.json({ items: await prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" }, take: 50 }) }); }
  catch (e) { next(e); }
});
userRouter.post("/me/notifications/:id/read", async (req, res, next) => {
  try {
    await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.user!.id }, data: { readAt: new Date() } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

userRouter.get("/me/preferences", async (req, res, next) => { try { const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, select: { notifPrefs: true } }); res.json({ prefs: u.notifPrefs ?? { inApp: true, push: false } }); } catch (e) { next(e); } });
userRouter.put("/me/preferences", async (req, res, next) => {
  try { const prefs = z.object({ inApp: z.boolean(), push: z.boolean().default(false) }).parse(req.body); await prisma.user.update({ where: { id: req.user!.id }, data: { notifPrefs: prefs } }); res.json({ prefs }); } catch (e) { next(e); }
});
userRouter.post("/me/device-token", async (req, res, next) => {
  try { const { token } = z.object({ token: z.string().min(10) }).parse(req.body); await prisma.deviceToken.upsert({ where: { token }, update: { userId: req.user!.id }, create: { token, userId: req.user!.id } }); res.json({ ok: true }); } catch (e) { next(e); }
});
export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMINISTRATOR"));
adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const [users, reports, liveEvidence, pendingEvidence, verifiedEvidence] = await Promise.all([
      prisma.user.count(),
      prisma.pollutionReport.count(),
      prisma.liveEvidence.count(),
      prisma.liveEvidence.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
      prisma.liveEvidence.count({ where: { status: "VERIFIED" } }),
    ]);
    res.json({ users, reports, liveEvidence, pendingEvidence, verifiedEvidence });
  } catch (e) { next(e); }
});
