// Workflow test against a running API + migrated database with a seeded admin.
// Run: API_URL=http://localhost:4000 SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... npm test
import { test } from "node:test";
import * as assert from "node:assert/strict";
const API = (process.env.API_URL ?? "http://localhost:4000") + "/api";
class Client {
  cookie = "";
  async call(path: string, method = "GET", body?: any, form?: FormData) {
    const r = await fetch(API + path, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), cookie: this.cookie }, body: form ?? (body ? JSON.stringify(body) : undefined) });
    const sc = r.headers.get("set-cookie"); if (sc) this.cookie = sc.split(";")[0];
    const ct = r.headers.get("content-type") ?? ""; return { status: r.status, data: ct.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()) as any };
  }
}
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const photo = () => { const f = new FormData(); f.append("photo", new Blob([png], { type: "image/png" }), "a.png"); return f; };
const id = Date.now(), pw = "Passw0rdTest!";
const reg = async (n: string) => { const c = new Client(); const r = await c.call("/auth/register", "POST", { fullName: n, email: `${n}${id}@test.org`, password: pw }); assert.equal(r.status, 201); return { c, id: r.data.user.id as string }; };

test("core reporting, map and notification workflow", async () => {
  const admin = new Client();
  assert.equal((await admin.call("/auth/admin/login", "POST", { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD })).status, 200);
  const vol = await reg("volunteer");
  assert.equal((await vol.c.call("/admin/stats")).status, 403, "non-admin blocked from admin API");

  // Removed endpoints return 404
  assert.equal((await vol.c.call("/groups")).status, 404, "groups API removed");
  assert.equal((await vol.c.call("/campaigns")).status, 404, "campaigns API removed");

  // User workflow: submit report with photo + GPS, verify, view on map
  const f = photo(); Object.entries({ latitude: "8.7139", longitude: "77.7567", category: "PLASTIC", wasteVolume: "3" }).forEach(([k, v]) => f.append(k, v));
  const rep = await vol.c.call("/reports", "POST", undefined, f); assert.equal(rep.status, 201);
  assert.equal((await vol.c.call("/reports/mine")).data.items.length, 1);
  const bad = new FormData(); bad.append("photo", new Blob(["not an image"], { type: "image/png" }), "x.png"); ["latitude", "longitude", "category"].forEach((k, i) => bad.append(k, ["8.8", "77.8", "FOOD"][i]));
  assert.equal((await vol.c.call("/reports", "POST", undefined, bad)).status, 415, "fake image rejected");

  assert.equal((await admin.call(`/reports/${rep.data.report.id}/status`, "PATCH", { status: "VERIFIED" })).status, 200);
  assert.ok((await vol.c.call("/reports")).data.items.length >= 1);

  // Notifications & stats
  assert.ok((await vol.c.call("/users/me/notifications")).data.items.length >= 1);
  assert.equal((await vol.c.call("/users/me/stats")).status, 200);
  assert.equal((await admin.call("/admin/broadcast", "POST", { title: "River alert", body: "Please keep the riverbank clean." })).status, 200);

  // Admin stats & analytics
  const st = await admin.call("/admin/stats"); assert.equal(st.status, 200); assert.ok(st.data.reports >= 1);
  assert.equal((await admin.call("/admin/analytics")).status, 200);
  assert.ok((await admin.call("/admin/audit-logs")).data.items.length > 0);
});
