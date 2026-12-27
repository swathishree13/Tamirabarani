import { Router, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { prisma } from "../lib/prisma";
import { config } from "../lib/config";
import { audit } from "../lib/audit";
import { HttpError, requireAuth } from "../middleware/auth";

export const authRouter = Router();
authRouter.use(rateLimit({ windowMs: 15 * 60_000, limit: 100 }));

const password = z.string().min(10, "Use at least 10 characters").regex(/[A-Za-z]/).regex(/\d/, "Include a number");
const registerSchema = z.object({
  fullName: z.string().trim().min(2), email: z.string().email().toLowerCase(), password,
  mobile: z.string().regex(/^[0-9+\-\s]{8,15}$/).optional(), district: z.string().optional(),
  organization: z.string().optional(),
});
const loginSchema = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(1) });

function issue(res: Response, id: string, role: string) {
  const token = jwt.sign({ sub: id, role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn as any });
  res.cookie("tg_token", token, { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, maxAge: 7 * 864e5 });
}
const safe = (u: any) => ({ id: u.id, email: u.email, role: u.role, profile: u.profile });

authRouter.post("/register", async (req, res, next) => {
  try {
    const d = registerSchema.parse(req.body);
    if (await prisma.user.findUnique({ where: { email: d.email } })) throw new HttpError(409, "Email already registered");
    const org = d.organization
      ? await prisma.organization.upsert({ where: { name: d.organization }, update: {}, create: { name: d.organization } }) : null;
    const user = await prisma.user.create({
      data: { email: d.email, passwordHash: await bcrypt.hash(d.password, 12), role: "PUBLIC_USER",
        profile: { create: { fullName: d.fullName, mobile: d.mobile, district: d.district, organizationId: org?.id } } },
      include: { profile: true },
    });
    issue(res, user.id, user.role);
    await audit(user.id, "auth.register", "User", user.id);
    res.status(201).json({ user: safe(user) });
  } catch (e) { next(e); }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const { email, password: pw } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email }, include: { profile: true } });
    if (!user || !(await bcrypt.compare(pw, user.passwordHash))) throw new HttpError(401, "Invalid email or password");
    if (user.status !== "ACTIVE") throw new HttpError(403, "Account suspended");
    issue(res, user.id, user.role);
    await audit(user.id, "auth.login");
    res.json({ user: safe(user) });
  } catch (e) { next(e); }
});

// Admin portal login: same credentials, but only ADMINISTRATOR accounts are admitted.
authRouter.post("/admin/login", async (req, res, next) => {
  try {
    const { email, password: pw } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email }, include: { profile: true } });
    if (!user || user.role !== "ADMINISTRATOR" || !(await bcrypt.compare(pw, user.passwordHash)))
      throw new HttpError(401, "Invalid administrator credentials");
    issue(res, user.id, user.role);
    await audit(user.id, "auth.admin_login");
    res.json({ user: safe(user) });
  } catch (e) { next(e); }
});

authRouter.post("/logout", (_req, res) => { res.clearCookie("tg_token"); res.json({ ok: true }); });

authRouter.get("/google/config", (_req, res) => {
  res.json({ clientId: config.googleClientId || null });
});

authRouter.post("/google", async (req, res, next) => {
  try {
    if (!config.googleClientId) {
      throw new HttpError(503, "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID to your environment.");
    }
    const { credential } = z.object({ credential: z.string().min(20) }).parse(req.body);
    const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (!verifyRes.ok) throw new HttpError(401, "Invalid Google sign-in token");
    const info = (await verifyRes.json()) as {
      aud?: string;
      iss?: string;
      email?: string;
      email_verified?: string | boolean;
      exp?: string | number;
      name?: string;
      picture?: string;
    };
    const validIss = info.iss === "https://accounts.google.com" || info.iss === "accounts.google.com";
    const verified = info.email_verified === true || info.email_verified === "true";
    const notExpired = Number(info.exp) * 1000 > Date.now();
    if (!info.email || !verified || !validIss || !notExpired || info.aud !== config.googleClientId) {
      throw new HttpError(401, "Google token verification failed");
    }

    const email = info.email.toLowerCase();
    let user = await prisma.user.findUnique({ where: { email }, include: { profile: true } });
    if (user) {
      if (user.status !== "ACTIVE") throw new HttpError(403, "Account suspended");
    } else {
      const randomPw = crypto.randomBytes(32).toString("hex");
      user = await prisma.user.create({
        data: {
          email,
          passwordHash: await bcrypt.hash(randomPw, 12),
          role: "PUBLIC_USER",
          profile: {
            create: {
              fullName: (info.name || email.split("@")[0]).trim().slice(0, 100),
              imageUrl: info.picture || undefined,
            },
          },
        },
        include: { profile: true },
      });
      await audit(user.id, "auth.google_register", "User", user.id);
    }

    issue(res, user.id, user.role);
    await audit(user.id, "auth.google_login");
    res.json({ user: safe(user) });
  } catch (e) { next(e); }
});

// Public session check for initial SPA boot: returns 200 { user: null } when signed out (no noisy 401 console errors).
authRouter.get("/session", async (req, res) => {
  try {
    const token = req.cookies?.tg_token ?? req.headers.authorization?.replace("Bearer ", "");
    if (!token) return res.json({ user: null });
    const p = jwt.verify(token, config.jwtSecret) as { sub: string };
    const user = await prisma.user.findUnique({ where: { id: p.sub }, include: { profile: true } });
    if (!user || user.status !== "ACTIVE") return res.json({ user: null });
    res.json({ user: safe(user) });
  } catch {
    res.json({ user: null });
  }
});

authRouter.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, include: { profile: true } });
    res.json({ user: safe(user) });
  } catch (e) { next(e); }
});

authRouter.post("/forgot-password", async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email().toLowerCase() }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      const raw = crypto.randomBytes(32).toString("hex");
      await prisma.passwordResetToken.create({ data: { userId: user.id,
        tokenHash: crypto.createHash("sha256").update(raw).digest("hex"), expiresAt: new Date(Date.now() + 3600_000) } });
      // TODO(email provider): send link. Dev only: log it, never return it to the client.
      if (process.env.NODE_ENV !== "production") console.log(`[dev] reset link: ${config.origins[0]}/reset-password?token=${raw}`);
    }
    res.json({ ok: true }); // identical response whether or not the account exists
  } catch (e) { next(e); }
});

authRouter.post("/reset-password", async (req, res, next) => {
  try {
    const { token, password: pw } = z.object({ token: z.string(), password }).parse(req.body);
    const rec = await prisma.passwordResetToken.findUnique({ where: { tokenHash: crypto.createHash("sha256").update(token).digest("hex") } });
    if (!rec || rec.usedAt || rec.expiresAt < new Date()) throw new HttpError(400, "Reset link is invalid or expired");
    await prisma.$transaction([
      prisma.user.update({ where: { id: rec.userId }, data: { passwordHash: await bcrypt.hash(pw, 12) } }),
      prisma.passwordResetToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
    ]);
    await audit(rec.userId, "auth.password_reset");
    res.json({ ok: true });
  } catch (e) { next(e); }
});
