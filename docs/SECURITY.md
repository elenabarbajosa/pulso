# Seguridad y privacidad

**No se afirma cumplimiento legal** (RGPD, LOPDGDD, HIPAA u otros). Los datos de salud son categorías especiales: antes de ofrecer Pulso a terceros necesitas asesoramiento jurídico, base legal, política de privacidad, registro de tratamientos y, probablemente, una evaluación de impacto. Esta lista describe controles técnicos, no una certificación.

## Controles implementados

| Área | Control |
|---|---|
| Identidad | El `uid` interno sale de la sesión (JWT firmado por Auth.js) y se comprueba que el perfil exista en Redis. Ninguna ruta acepta un identificador de usuario del cliente. |
| Autorización | Toda ruta `/api/*` de datos devuelve 401 sin sesión. Comprobado con `next start` y autenticación configurada: bootstrap, account, state, journal y WHOOP → 401/redirección; `/api/demo` → 403; cron con secreto incorrecto → 401; webhook sin firma → 401. |
| Demo | Solo disponible si `ALLOW_DEMO` lo permite (por defecto, solo cuando no hay autenticación). La cookie demo no da acceso a ninguna API de datos: el demo vive en el navegador. |
| Tokens WHOOP | Cifrados con AES-256-GCM (clave `TOKEN_ENCRYPTION_KEY`, AAD ligada al usuario). Solo en servidor. Refresco bajo bloqueo en Redis para no perder la rotación. |
| OAuth | `state` aleatorio de un solo uso; redirect URI fija; Google solo con correo verificado. |
| Webhook | Firma HMAC obligatoria, sin firma válida no se procesa; límite de peticiones. |
| Datos | Namespaces separados por usuario (`pulso:u:{uid}:…`). Edición concurrente con control de versión (CAS). Las cachés tienen TTL; los datos persistentes no. |
| Borrado | `DELETE /api/account` exige escribir «ELIMINAR»; revoca WHOOP, borra todas las claves del usuario y la sesión deja de valer. Exportación JSON desde Ajustes. |
| Navegador | Sin datos de salud en `localStorage` en modo real (solo preferencias de apariencia). En modo demo, datos ficticios. |
| Web | Cabeceras de seguridad (HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy), Zod en entradas, errores genéricos, sin tokens ni datos de salud en logs. CSV neutraliza inyección de fórmulas. |
| Dependencias | `npm audit --omit=dev` sin vulnerabilidades en la fecha de construcción (con una `override` de `postcss`). |

## Lo que debes hacer tú antes de abrirlo a otros

- Rotar y guardar en el gestor de secretos de Vercel: `AUTH_SECRET`, `TOKEN_ENCRYPTION_KEY`, `WHOOP_CLIENT_SECRET`, `CRON_SECRET`. Perder `TOKEN_ENCRYPTION_KEY` obliga a reconectar WHOOP a todos.
- `ALLOW_DEMO=false` y, si no quieres registro abierto, `REGISTRATION_MODE=invite`.
- Redactar política de privacidad y condiciones, e informar a cada usuario.
- Activar cifrado en reposo y copias en tu plan de Upstash si lo necesitas (los planes gratuitos no las garantizan).
- Revisar los términos de la API de WHOOP y de los planes de Vercel y Upstash.

## Límites conocidos

- Sin pruebas de penetración ni auditoría independiente.
- El límite de peticiones usa Redis (INCR+EXPIRE); no sustituye a un WAF.
- Sin autenticación de dos factores propia (depende de tu cuenta de Google).
- No hay registro de auditoría de accesos.
- La clave de cifrado única no admite rotación automática.
