// Adaptadores de pasarela. Hoy ninguno está encendido: CAJA cobra con pagos manuales (manual.js).
// Para sumar Culqi u otra: escribir una función que devuelva este contrato y registrarla en PASARELAS. Nada más cambia.
//   nombre                                   texto fijo; separa sus identificadores en la base
//   crear(s, {correo, titulo, retorno})      → { url, suscripcion }   s: fila de saas.subscriptions; url https de la pasarela
//   suscripcion(id), cancelar(id)            → { id, ref: s.id, estado: pending|authorized|paused|cancelled, importe, moneda, proxima }
//   cobro(id)                                → { suscripcion, pago|null }
//   pago(id)                                 → { id, estado: approved|…|refunded|charged_back, importe (unidades, no céntimos), moneda, pagado, actualizado }
//   aviso({url, headers, cuerpo})            → { clase: suscripcion|cobro|pago, id, evento (único y firmado) } · null si no interesa · Falla 401 si la firma no cuadra
import { Falla } from "./falla.js";
const enc = new TextEncoder();
// x-signature: "ts=…,v1=…" → HMAC-SHA256 de "id:…;request-id:…;ts:…;" (igual que el SDK oficial: request-id se omite si no llegó)
export async function firmaMP(secreto, { xSignature, xRequestId, dataId }) {
  const p = Object.fromEntries(String(xSignature || "").split(",").map((x) => x.split("=").map((y) => y.trim())));
  if (!secreto || !/^\d+$/.test(p.ts || "") || !/^[0-9a-f]{64}$/.test(p.v1 || "") || !dataId) return false;
  const k = await crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", k, Uint8Array.from(p.v1.match(/../g), (h) => parseInt(h, 16)), enc.encode(`id:${String(dataId).toLowerCase()};${xRequestId ? `request-id:${xRequestId};` : ""}ts:${p.ts};`));
}

export function mercadoPago({ token, secreto, fetch: f = fetch }) {
  const api = async (metodo, ruta, cuerpo, idem) => {
    const r = await f("https://api.mercadopago.com" + ruta, { method: metodo, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(idem ? { "X-Idempotency-Key": idem } : {}) }, body: cuerpo && JSON.stringify(cuerpo) });
    if (!r.ok) throw new Falla(502, "La pasarela respondió " + r.status);
    return r.json();
  };
  const sus = (x) => ({ id: String(x.id), ref: x.external_reference || "", estado: x.status, importe: x.auto_recurring?.transaction_amount, moneda: x.auto_recurring?.currency_id, proxima: x.next_payment_date || null });
  const id = (x) => { if (!/^[A-Za-z0-9_-]{1,64}$/.test(x)) throw new Falla(400, "Identificador inválido"); return x; };
  const CLASE = { subscription_preapproval: "suscripcion", subscription_authorized_payment: "cobro", payment: "pago" };
  return {
    nombre: "mercadopago",
    async aviso({ url, headers, cuerpo }) {
      const dataId = url.searchParams.get("data.id"), tipo = url.searchParams.get("type") || cuerpo.type, xSignature = headers.get("x-signature"), xRequestId = headers.get("x-request-id");
      if (!(await firmaMP(typeof secreto === "function" ? secreto() : secreto, { xSignature, xRequestId, dataId }))) throw new Falla(401, "Firma inválida");
      if (!Object.hasOwn(CLASE, tipo)) return null;
      return { clase: CLASE[tipo], id: dataId, evento: [dataId, tipo, xSignature.match(/ts=\s*(\d+)/)[1], xRequestId || ""].join(":") };   // solo datos firmados (el tipo, de una lista cerrada)
    },
    async crear(s, { correo, titulo, retorno }) {
      const x = await api("POST", "/preapproval", { reason: titulo, external_reference: s.id, payer_email: correo, back_url: retorno, status: "pending",
        auto_recurring: { frequency: s.periodo === "anual" ? 12 : 1, frequency_type: "months", transaction_amount: Number(s.importe), currency_id: s.moneda, ...(s.prueba_dias > 0 ? { free_trial: { frequency: s.prueba_dias, frequency_type: "days" } } : {}) } }, s.id);
      return { url: x.init_point, suscripcion: sus(x) };
    },
    suscripcion: async (i) => sus(await api("GET", "/preapproval/" + id(i))),
    cancelar: async (i) => sus(await api("PUT", "/preapproval/" + id(i), { status: "cancelled" })),
    cobro: async (i) => { const x = await api("GET", "/authorized_payments/" + id(i)); return { suscripcion: x.preapproval_id, pago: x.payment?.id ? String(x.payment.id) : null }; },
    pago: async (i) => { const x = await api("GET", "/v1/payments/" + id(i)); return { id: String(x.id), estado: x.status, importe: x.transaction_amount, moneda: x.currency_id, pagado: x.date_approved || null, actualizado: x.date_last_updated || x.date_created }; },
  };
}

// env(nombre) lee un secreto del backend. Solo se pide lo de la pasarela elegida.
export const PASARELAS = { mercadopago: (env) => mercadoPago({ token: env("MP_ACCESS_TOKEN"), secreto: () => env("MP_WEBHOOK_SECRET") }) };
export const pasarela = (nombre, env) => { if (!nombre) return null; if (!Object.hasOwn(PASARELAS, nombre)) throw new Error("Pasarela desconocida"); return PASARELAS[nombre](env); };
