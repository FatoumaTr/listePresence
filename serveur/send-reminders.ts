// Fonction Supabase "send-reminders" : envoie les rappels de cours (notifications push).
// Appelée chaque minute par pg_cron. Désactiver "Verify JWT" : l'accès est protégé par CRON_SECRET.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

// <logic>
const WD: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
function localParts(ms: number, tz: string) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, wd: WD[p.weekday], hm: `${p.hour}:${p.minute}` };
}
function slotActive(s: any, sems: any[], date: string) {
  if (!s.sem) return true;
  const m = (sems || []).find((x: any) => x.id === s.sem);
  return !!m && (!m.debut || date >= m.debut) && (!m.fin || date <= m.fin);
}
// Créneaux dont le début tombe dans la minute (ou la précédente) à "maintenant + délai de rappel".
function dueSlots(edt: any, nowMs: number, tz: string) {
  if (!edt || !Array.isArray(edt.slots)) return [];
  const rap = [5, 10, 15, 30, 60].includes(+edt.rappel) ? +edt.rappel : 15;
  const out = new Map<string, any>();
  for (const k of [0, 1]) {
    let L;
    try { L = localParts(nowMs + (rap - k) * 60000, tz); } catch { L = localParts(nowMs + (rap - k) * 60000, "UTC"); }
    for (const s of edt.slots) {
      if (+s.j === L.wd && s.d === L.hm && slotActive(s, edt.sems, L.date)) out.set(s.id + "|" + L.date, { slot: s, date: L.date, rap });
    }
  }
  return [...out.values()];
}
// </logic>

const TITLE: Record<string, (n: number, h: string) => string> = {
  fr: (n, h) => `Cours dans ${n} min · ${h}`,
  en: (n, h) => `Class in ${n} min · ${h}`,
  ar: (n, h) => `حصة بعد ${n} دقيقة · ${h}`,
};

const env = (k: string) => Deno.env.get(k) ?? "";
webpush.setVapidDetails(env("VAPID_SUBJECT") || "mailto:contact@example.com", env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const secret = env("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "forbidden" }, 403);
  const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const now = Date.now();
  await sb.from("push_sent").delete().lt("at", new Date(now - 2 * 86400e3).toISOString());

  const { data: subs, error } = await sb.from("push_subs").select("id,user_id,endpoint,p256dh,auth,tz,lang");
  if (error) return json({ error: error.message }, 500);
  if (!subs?.length) return json({ sent: 0 });

  const ids = [...new Set(subs.map((s) => s.user_id))];
  const { data: rows } = await sb.from("app_data").select("user_id,data").in("user_id", ids);
  const byUser = new Map((rows ?? []).map((r: any) => [r.user_id, r.data]));

  let sent = 0, failed = 0;
  await Promise.all(subs.map(async (sub) => {
    const data = byUser.get(sub.user_id);
    if (!data) return;
    for (const due of dueSlots(data.edt, now, sub.tz)) {
      const k = `${due.slot.id}|${due.date}|${sub.id}`;
      const { error: dup } = await sb.from("push_sent").insert({ user_id: sub.user_id, k });
      if (dup) continue; // déjà envoyé
      const cls = (data.classes ?? []).find((c: any) => c.id === due.slot.cls);
      const body = [due.slot.mat, cls?.name, cls?.ecole || due.slot.ec].filter(Boolean).join(" · ");
      const ses = (due.slot.mat ? due.slot.mat + " " : "") + due.slot.d;
      const payload = JSON.stringify({
        title: (TITLE[sub.lang] ?? TITLE.fr)(due.rap, due.slot.d),
        body,
        tag: k,
        url: `./?cls=${encodeURIComponent(due.slot.cls)}&ses=${encodeURIComponent(ses)}`,
      });
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 600, urgency: "high" });
        sent++;
      } catch (e: any) {
        failed++;
        if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from("push_subs").delete().eq("id", sub.id); // appareil désinstallé
        else await sb.from("push_sent").delete().eq("user_id", sub.user_id).eq("k", k); // on pourra réessayer à la minute suivante
      }
    }
  }));
  return json({ sent, failed });
});
