// Arranque común de las dos funciones. Cada una atiende solo sus rutas.
import { servicio, validador } from "./nucleo.js";
import { pasarela } from "./pasarelas.js";
const env = (k: string) => { const v = Deno.env.get(k); if (!v) throw new Error("Falta la variable " + k); return v; };
const url = env("SUPABASE_URL"), sr = env("SUPABASE_SERVICE_ROLE_KEY"), origenes: string[] = JSON.parse(env("SAAS_ORIGENES"));
export const arrancar = (rutas: "usuario" | "webhook") => {
const atender = servicio({
  rutas,
  async rpc(n: string, a: unknown) {
    const r = await fetch(`${url}/rest/v1/rpc/${n}`, { method: "POST", headers: { apikey: sr, Authorization: "Bearer " + sr, "Content-Type": "application/json" }, body: JSON.stringify(a) });
    const t = await r.text(), j = t ? JSON.parse(t) : null;
    if (!r.ok) throw Object.assign(new Error("rpc " + n), { code: j?.code, mensaje: j?.code === "P0422" ? j.message : undefined });
    return j;
  },
  usuario: rutas === "usuario" ? validador(JSON.parse(env("SAAS_EMISORES"))) : undefined, pasarela: pasarela(Deno.env.get("SAAS_PASARELA") || "", env),   // vacío: solo pagos manuales
  llave: rutas === "usuario" ? JSON.parse(env("LICENCIA_LLAVE_PRIVADA")) : null, horas: Number(Deno.env.get("LICENCIA_HORAS") || 72), retorno: rutas === "usuario" ? JSON.parse(Deno.env.get("SAAS_RETORNO") || "{}") : {}, registrar: (m: string) => console.error(m),
});
Deno.serve(async (req) => {
  const o = req.headers.get("origin") || "", cors: Record<string, string> = origenes.includes(o) ? { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST", Vary: "Origin" } : {};
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const r = await atender(req); for (const [k, v] of Object.entries(cors)) r.headers.set(k, v); return r;
});
};
