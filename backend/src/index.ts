import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { ZodError } from "zod";
import { config, BACKEND_ROOT } from "./lib/config";
import { prisma } from "./lib/prisma";
import { HttpError } from "./middleware/auth";
import { authRouter } from "./routes/auth";
import { userRouter, adminRouter } from "./routes/users";
import { reportRouter } from "./routes/reports";
import { groupRouter, inviteRouter } from "./routes/groups";
import { campaignRouter } from "./routes/campaigns";
import { certRouter, verifyRouter } from "./routes/certificates";
import { sendReminders } from "./lib/reminders";
import { deleteExpiredRecords } from "./lib/notify";
import { liveRouter } from "./routes/liveproof";
import { adminCenter } from "./routes/admin";
import path from "path";
import { UPLOAD_DIR } from "./lib/upload";

export const app = express();
app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "https://cdnjs.cloudflare.com"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com"],
    imgSrc: ["'self'", "data:", "blob:", "https://cdnjs.cloudflare.com", "https://tile.openstreetmap.org", "https://*.tile.openstreetmap.org"],
    mediaSrc: ["'self'", "blob:"],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'self'"],
    upgradeInsecureRequests: config.cookieSecure ? [] : null,
  } },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
}));
// Allow the live camera and GPS for our own pages only.
app.use((_req, res, next) => { res.setHeader("Permissions-Policy", "camera=(self), geolocation=(self), microphone=()"); next(); });
app.use(cors({ origin: config.origins, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use(["/app.js", "/liveproof.js", "/styles.css", "/index.html"], (_req, res, next) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  next();
});

app.get("/api/health", async (_req, res) => {
  try { await prisma.$queryRaw`SELECT 1`; res.json({ ok: true, db: "up" }); }
  catch { res.status(503).json({ ok: false, db: "down" }); }
});
app.get("/api/cron/notifications", async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.get("authorization") !== `Bearer ${secret}`) return res.status(401).json({ error: "Unauthorized" });
  try {
    const deleted = await deleteExpiredRecords();
    res.json({ ok: true, deleted });
  } catch (error) {
    console.error("Expired notification cleanup failed", error);
    res.status(500).json({ error: "Notification cleanup failed" });
  }
});
app.use("/api/auth", authRouter);
app.use("/api/users", userRouter);
app.use("/api/admin", adminRouter);
app.use("/api/admin", adminCenter);
app.use("/api/reports", reportRouter);
app.use("/api/groups", groupRouter);
app.use("/api/invitations", inviteRouter);
app.use("/api/campaigns", campaignRouter);
app.use("/api/liveproof", liveRouter);
app.use("/api/certificates", certRouter);
app.use("/api/verify", verifyRouter);
app.use(express.static(path.join(BACKEND_ROOT, "public")));
app.use("/uploads", express.static(UPLOAD_DIR, { dotfiles: "deny", index: false }));

app.use((e: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (e instanceof ZodError) return res.status(400).json({ error: "Validation failed", fields: e.flatten().fieldErrors });
  if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
  console.error(e);
  res.status(500).json({ error: "Internal server error" });
});
if (require.main === module) {
  app.listen(config.port, "0.0.0.0", () => console.log(`\nThamirabarani Guardian running\n  Open: http://localhost:${config.port}\n  Health: http://localhost:${config.port}/api/health\n`));
  setInterval(() => sendReminders().catch(console.error), 3600_000);
  setInterval(() => deleteExpiredRecords().catch(console.error), 86400_000);
}

export default app;
