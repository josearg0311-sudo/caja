// Supabase Edge Function "saas". Desplegar con verify_jwt = false: el webhook no trae token y los demás se validan aquí.
import { mercadoPago, servicio, validador } from "./nucleo.js";
const env = (k: string) => { const v = Deno.env.get(k); if (!v) throw new Error("Falta la variable " + k); return v; };
const url = env("SUPABASE_URL"), sr = env("SUPABASE_SERVICE_ROLE_KEY"), origenes: string[] = JSON.parse(env("SAAS_ORIGENES"));
const atender = servicio({
  async rpc(n: string, a: unknown) {
    const r = await fetch(`${url}/rest/v1/rpc/${n}`, { method: "POST", headers: { apikey: sr, Authorization: "Bearer " + sr, "Content-Type": "application/json" }, body: JSON.stringify(a) });
    const t = await r.text(), j = t ? JSON.parse(t) : null;
    if (!r.ok) throw Object.assign(new Error("rpc " + n), { code: j?.code });
    return j;
  },
  usuario: validador(JSON.parse(env("SAAS_EMISORES"))), pasarela: mercadoPago({ token: env("MP_ACCESS_TOKEN") }), secretoWebhook: env("MP_WEBHOOK_SECRET"),
  llave: JSON.parse(env("LICENCIA_LLAVE_PRIVADA")), horas: Number(Deno.env.get("LICENCIA_HORAS") || 72), retorno: JSON.parse(env("SAAS_RETORNO")), registrar: (m: string) => console.error(m),
});
Deno.serve(async (req) => {
  const o = req.headers.get("origin") || "", cors: Record<string, string> = origenes.includes(o) ? { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST", Vary: "Origin" } : {};
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const r = await atender(req); for (const [k, v] of Object.entries(cors)) r.headers.set(k, v); return r;
});
