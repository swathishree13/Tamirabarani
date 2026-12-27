import { Router, Response } from "express";
import PDFDocument from "pdfkit";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole, HttpError } from "../middleware/auth";
import { audit } from "../lib/audit";
import { notifyMany } from "../lib/notify";
import { bbox, km } from "../lib/geo";

export const adminCenter = Router();
adminCenter.use(requireAuth, requireRole("ADMINISTRATOR"));
const ah = (fn: (req: any, res: Response) => Promise<unknown>) => (req: any, res: Response, next: any) => fn(req, res).catch(next);

adminCenter.get("/stats", ah(async (_q, res) => {
  const cfg = await prisma.priorityConfig.upsert({ where: { id: 1 }, update: {}, create: {} });
  const vis = { in: ["VERIFIED", "PRIORITIZED", "CLEANING_IN_PROGRESS", "CLEANING_COMPLETED", "CLOSED"] as any };
  const [users, reports, verifiedReports, hotspots, liveEvidence, pendingReviews, verifiedEvidence, rejectedEvidence] = await Promise.all([
    prisma.user.count(),
    prisma.pollutionReport.count(),
    prisma.pollutionReport.count({ where: { status: vis } }),
    prisma.pollutionReport.count({ where: { status: vis, priority: { gte: cfg.hotspotThreshold } } }),
    prisma.liveEvidence.count(),
    prisma.liveEvidence.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
    prisma.liveEvidence.count({ where: { status: "VERIFIED" } }),
    prisma.liveEvidence.count({ where: { status: "REJECTED" } }),
  ]);
  res.json({ users, reports, verifiedReports, highPriorityHotspots: hotspots, liveEvidence, pendingReviews, verifiedEvidence, rejectedEvidence });
}));

// Users
adminCenter.get("/users", ah(async (req, res) => {
  const { q, status } = z.object({ q: z.string().optional(), status: z.enum(["ACTIVE", "SUSPENDED"]).optional() }).parse(req.query);
  res.json({
    items: await prisma.user.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { profile: { fullName: { contains: q, mode: "insensitive" } } }] } : {}),
      },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        profile: { select: { fullName: true, district: true } },
        _count: { select: { reports: true, liveEvidence: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  });
}));

adminCenter.post("/users/:id/suspend", ah(async (req, res) => {
  const { suspend, reason } = z.object({ suspend: z.boolean(), reason: z.string().min(5) }).parse(req.body);
  const u = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!u || u.role === "ADMINISTRATOR") throw new HttpError(400, "Administrators cannot be suspended here");
  await prisma.user.update({ where: { id: u.id }, data: { status: suspend ? "SUSPENDED" : "ACTIVE", suspendedReason: suspend ? reason : null } });
  await audit(req.user.id, suspend ? "user.suspend" : "user.restore", "User", u.id, { reason });
  res.json({ ok: true });
}));

// Reports
adminCenter.get("/reports", ah(async (req, res) => {
  const q = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional(), category: z.string().optional(), status: z.string().optional(), minPriority: z.coerce.number().optional(), district: z.string().optional() }).parse(req.query);
  res.json({
    items: await prisma.pollutionReport.findMany({
      where: {
        mergedIntoId: null,
        ...(q.category ? { category: q.category as any } : {}),
        ...(q.status ? { status: q.status as any } : {}),
        ...(q.minPriority ? { priority: { gte: q.minPriority } } : {}),
        ...((q.from || q.to) ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
        ...(q.district ? { location: { district: q.district } } : {}),
      },
      include: { location: true, reporter: { select: { email: true, profile: { select: { fullName: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  });
}));

adminCenter.get("/reports/review-history", ah(async (_req, res) => {
  const items = await prisma.auditLog.findMany({
    where: { action: { in: ["report.status", "liveproof.review"] }, createdAt: { gte: new Date(Date.now() - 15 * 864e5) } },
    orderBy: { createdAt: "desc" },
    take: 1000,
    include: { actor: { select: { email: true } } },
  });
  res.json({ items });
}));

adminCenter.patch("/reports/:id/priority", ah(async (req, res) => {
  const { priority } = z.object({ priority: z.number().min(0) }).parse(req.body);
  const r = await prisma.pollutionReport.update({ where: { id: req.params.id }, data: { priority } });
  await audit(req.user.id, "report.priority", "PollutionReport", r.id, { priority });
  res.json({ report: r });
}));

adminCenter.get("/reports/:id/duplicates", ah(async (req, res) => {
  const r = await prisma.pollutionReport.findUnique({ where: { id: req.params.id }, include: { location: true } });
  if (!r) throw new HttpError(404, "Not found");
  const b = bbox(r.location.latitude, r.location.longitude, 0.05);
  const c = await prisma.pollutionReport.findMany({ where: { id: { not: r.id }, mergedIntoId: null, category: r.category, location: { latitude: b.lat, longitude: b.lng } }, include: { location: true } });
  res.json({ items: c.filter((x) => km(r.location.latitude, r.location.longitude, x.location.latitude, x.location.longitude) <= 0.05) });
}));

adminCenter.post("/reports/:id/merge", ah(async (req, res) => {
  const { intoId } = z.object({ intoId: z.string() }).parse(req.body);
  if (intoId === req.params.id) throw new HttpError(400, "Cannot merge a report into itself");
  await prisma.$transaction(async (tx) => {
    const [a, t] = await Promise.all([tx.pollutionReport.findUnique({ where: { id: req.params.id } }), tx.pollutionReport.findUnique({ where: { id: intoId } })]);
    if (!a || !t) throw new HttpError(404, "Report not found");
    await tx.pollutionReport.update({ where: { id: t.id }, data: { photoUrls: [...t.photoUrls, ...a.photoUrls], priority: t.priority + 1 } });
    await tx.pollutionReport.update({ where: { id: a.id }, data: { mergedIntoId: t.id, status: "CLOSED" } });
  });
  await audit(req.user.id, "report.merge", "PollutionReport", req.params.id, { intoId });
  res.json({ ok: true });
}));

// Analytics: only counts are reported; nothing is estimated.
adminCenter.get("/analytics", ah(async (_q, res) => {
  const [monthly, district, categories, liveByStatus] = await Promise.all([
    prisma.$queryRaw`SELECT to_char(date_trunc('month',"createdAt"),'YYYY-MM') m, count(*)::int n FROM "PollutionReport" GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw`SELECT coalesce(l.district,'Unspecified') district, count(*)::int reports FROM "PollutionReport" r JOIN "PollutionLocation" l ON l.id=r."locationId" GROUP BY 1 ORDER BY 2 DESC`,
    prisma.pollutionReport.groupBy({ by: ["category"], _count: true }),
    prisma.liveEvidence.groupBy({ by: ["status"], _count: true }),
  ]);
  res.json({
    monthlyReports: monthly,
    districtActivity: district,
    categoryDistribution: categories.map((c) => ({ category: c.category, count: c._count })),
    liveEvidenceByStatus: liveByStatus.map((s) => ({ status: s.status, count: s._count })),
  });
}));

// Exports
const csv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return "";
  const k = Object.keys(rows[0]);
  const e = (v: unknown) => {
    let s = v instanceof Date ? v.toISOString() : String(v ?? "");
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return [k.join(","), ...rows.map((r) => k.map((c) => e(r[c])).join(","))].join("\n");
};

adminCenter.get("/export/:kind.csv", ah(async (req, res) => {
  let rows: Record<string, unknown>[] = [];
  if (req.params.kind === "reports") {
    rows = (await prisma.pollutionReport.findMany({ include: { location: true } })).map((r) => ({
      id: r.id, category: r.category, status: r.status, priority: r.priority,
      lat: r.location.latitude, lng: r.location.longitude, createdAt: r.createdAt,
    }));
  } else if (req.params.kind === "liveproof") {
    rows = (await prisma.liveEvidence.findMany()).map((e) => ({
      ref: e.ref, activityType: e.activityType, status: e.status,
      lat: e.latitude, lng: e.longitude, gpsAccuracy: e.gpsAccuracy,
      serverTimestamp: e.serverTimestamp,
    }));
  } else {
    throw new HttpError(404, "Unknown export");
  }
  await audit(req.user.id, "export", req.params.kind);
  res.type("text/csv").attachment(`${req.params.kind}.csv`).send(csv(rows));
}));

adminCenter.get("/export/summary.pdf", ah(async (_req, res) => {
  const s = await prisma.$transaction([
    prisma.pollutionReport.count(),
    prisma.liveEvidence.count(),
    prisma.liveEvidence.count({ where: { status: "VERIFIED" } }),
    prisma.liveEvidence.count({ where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } } }),
  ]);
  const d = new PDFDocument({ margin: 50 });
  res.type("pdf").attachment("summary.pdf");
  d.pipe(res);
  d.fontSize(20).text("Thamirabarani Guardian: Impact Summary").fontSize(11).text(`Generated ${new Date().toISOString()}`).moveDown();
  d.text(`Pollution reports: ${s[0]}\nLive evidence submissions: ${s[1]}\nVerified evidence: ${s[2]}\nPending reviews: ${s[3]}`);
  d.end();
}));

adminCenter.get("/audit-logs", ah(async (req, res) => {
  const q = z.object({ action: z.string().optional(), actorId: z.string().optional(), page: z.coerce.number().int().min(1).default(1) }).parse(req.query);
  const reviewHistory = q.action === "report.status" || q.action === "liveproof.review";
  res.json({
    items: await prisma.auditLog.findMany({
      where: {
        ...(q.action ? { action: { contains: q.action } } : {}),
        ...(q.actorId ? { actorId: q.actorId } : {}),
        ...(reviewHistory ? { createdAt: { gte: new Date(Date.now() - 15 * 864e5) } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      skip: (q.page - 1) * 50,
      include: { actor: { select: { email: true } } },
    }),
  });
}));

adminCenter.get("/settings", ah(async (_q, res) => res.json({ priority: await prisma.priorityConfig.upsert({ where: { id: 1 }, update: {}, create: {} }) })));
adminCenter.put("/settings", ah(async (req, res) => {
  const d = z.object({ wReports: z.number(), wVolume: z.number(), wHazard: z.number(), wImpact: z.number(), wRepeat: z.number(), hotspotThreshold: z.number() }).parse(req.body);
  const p = await prisma.priorityConfig.upsert({ where: { id: 1 }, update: d, create: d });
  await audit(req.user.id, "settings.priority", "PriorityConfig", "1", d);
  res.json({ priority: p });
}));

adminCenter.post("/broadcast", ah(async (req, res) => {
  const { title, body, role } = z.object({
    title: z.string().min(3),
    body: z.string().min(3),
    role: z.enum(["PUBLIC_USER", "VOLUNTEER", "ADMINISTRATOR"]).optional(),
  }).parse(req.body);
  const ids = (await prisma.user.findMany({ where: { status: "ACTIVE", ...(role ? { role } : {}) }, select: { id: true } })).map((u) => u.id);
  await notifyMany(ids, title, body);
  await audit(req.user.id, "broadcast", "Notification", undefined, { count: ids.length });
  res.json({ sent: ids.length });
}));

adminCenter.put("/notice", ah(async (req, res) => {
  const d = z.object({
    title: z.string().trim().max(140).default(""),
    location: z.string().trim().max(200).default(""),
    date: z.string().trim().max(60).default(""),
    time: z.string().trim().max(60).default(""),
    enabled: z.boolean().default(true),
  }).parse(req.body);
  await prisma.auditLog.create({
    data: { actorId: req.user.id, action: "notice.update", entity: "NoticeBoard", entityId: "1", meta: d },
  });
  res.json({ notice: d });
}));
