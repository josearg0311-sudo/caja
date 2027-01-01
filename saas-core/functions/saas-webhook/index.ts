// Solo avisos de Mercado Pago. Única función con verify_jwt = false: el proveedor no trae token de usuario; se exige su firma x-signature.
import { arrancar } from "../_shared/arranque.ts";
arrancar("webhook");
