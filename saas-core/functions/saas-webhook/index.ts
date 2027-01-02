// Solo avisos de la pasarela (SAAS_PASARELA). Con pagos manuales NO se despliega. Única función con verify_jwt = false: el proveedor no trae token de usuario; se exige su firma x-signature.
import { arrancar } from "../_shared/arranque.ts";
arrancar("webhook");
