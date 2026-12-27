# Integración con WHOOP: qué está verificado y qué no

Fuente: documentación oficial en developer.whoop.com, consultada el 27/12/2026. Pulso no inventa capacidades de la API: todo lo marcado «verificado» procede de esa documentación; lo marcado «supuesto» es una decisión de implementación que debes comprobar.

## Verificado en la documentación

- OAuth 2.0 con código de autorización. URL de autorización `https://api.prod.whoop.com/oauth/oauth2/auth`, token `https://api.prod.whoop.com/oauth/oauth2/token`, API en `https://api.prod.whoop.com/developer` (endpoints v2).
- La URL de redirección debe estar registrada en el panel de desarrolladores.
- Scopes usados: `offline` (necesario para recibir refresh token), `read:recovery`, `read:cycles`, `read:sleep`, `read:workout`, `read:profile`, `read:body_measurement`.
- Al refrescar, WHOOP devuelve un access token **y un refresh token nuevos** (rotación). Cuerpo `application/x-www-form-urlencoded` con `grant_type=refresh_token`, `refresh_token`, `client_id`, `client_secret`, `scope=offline`.
- Endpoints usados: `/v2/cycle`, `/v2/recovery`, `/v2/activity/sleep`, `/v2/activity/workout`, `/v2/user/profile/basic`, `/v2/user/measurement/body`, y `DELETE /v2/user/access` para revocar.
- Paginación: `limit` (por defecto 10, máx. 25), `start` (inclusive), `end` (exclusivo), `nextToken`; respuesta con `records` y `next_token`.
- Límites: 100 peticiones por minuto y 10.000 al día por cliente; HTTP 429 al superarlos; cabeceras `X-RateLimit-*`. Pulso respeta el 429 y reintenta con espera.
- Los registros tienen `score_state` (`SCORED`, `PENDING_SCORE`, `UNSCORABLE`). Pulso solo usa los puntuados: un registro sin puntuar es **dato ausente**, nunca cero.
- Webhooks: `recovery.updated`, `sleep.updated`, `workout.updated` (y `.deleted`). La carga solo trae `user_id`, `id`, `type`, `trace_id`; Pulso vuelve a consultar la API. No hay webhooks para ciclos ni medidas corporales.
- Una app nueva tiene un límite inicial de miembros (documentado: 10) hasta su aprobación.

## Supuesto o no verificado (compruébalo con tu cuenta real)

1. **Firma del webhook.** Cabeceras `X-WHOOP-Signature` y `X-WHOOP-Signature-Timestamp`; HMAC-SHA256 con el secreto de cliente, en base64, sobre timestamp + cuerpo. Esto procede de una guía de terceros (Hookdeck), no de la documentación oficial. Pulso **rechaza** cualquier llamada que no valide (falla cerrado). Si con eventos reales todos se rechazan, revisa `src/lib/server/whoop/webhook.ts`. La sincronización manual y la diaria siguen funcionando.
2. **PKCE:** no he encontrado soporte documentado; no se usa. Protección: `state` aleatorio de un solo uso ligado a la sesión + secreto de cliente en el servidor.
3. **Vida del refresh token:** no documentada. Si el refresco falla definitivamente, la conexión pasa a «requiere reconexión» y la app lo indica.
4. **Asignación de día:** sueño y recuperación se asignan al día local de despertar (zona horaria del usuario, con `timezone_offset` del registro); el ciclo, al día de inicio. Es mi convención. Puede diferir de la app de WHOOP en noches partidas o viajes.
5. **Longitud mínima de `state`:** no documentada; se usan 32 bytes aleatorios.
6. **Campos opcionales** (SpO₂, temperatura de piel…) pueden faltar según el dispositivo; se tratan como ausentes.

## Qué se ha probado

- Con tests unitarios contra respuestas **simuladas** con la forma documentada: normalización, paginación, 429, rotación de tokens con bloqueo (dos refrescos simultáneos no pisan el refresh token), aislamiento entre usuarios, borrado y exportación.
- **No** se ha probado contra la API real. La primera conexión real es la prueba de integración pendiente.

## Aprobación de WHOOP

Hasta que WHOOP apruebe la app, solo puede usarse con un número reducido de miembros. WHOOP pide, según su documentación y comentarios de la comunidad: probar con al menos un miembro, datos de contacto, política de privacidad y cumplir sus guías de diseño. Los tiempos no están garantizados.
