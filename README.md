# Pulso · plataforma personal de inteligencia de salud (WHOOP)

Aplicación web multiusuario que convierte tus datos de WHOOP en un panel personalizable: recuperación, sueño, actividad, monitor de salud, analítica, estilo de vida y viajes, e informes.

> **Aviso.** Pulso no es un producto sanitario: no diagnostica ni sustituye el consejo médico. No está afiliado a WHOOP, Inc. Las comparaciones son siempre contra *tu propia* línea base, nunca contra umbrales médicos. Este proyecto no afirma cumplir ningún reglamento legal (RGPD u otros): ver [docs/SECURITY.md](docs/SECURITY.md).

## Estado real del proyecto (léelo primero)

| Parte | Estado |
|---|---|
| Modo demo (datos ficticios, sin credenciales) | Probado en navegador (escritorio y móvil) |
| Paneles, editor, plantillas, vistas, informes, diario, ajustes | Probado en modo demo |
| Analítica determinista | Con tests unitarios |
| Capa WHOOP (OAuth, refresco, sync, webhook), Redis, Auth.js | **Implementada y probada con tests contra simulaciones; NO probada contra la API real de WHOOP, ni contra Google, ni contra un Upstash real.** |

La primera conexión real con tu cuenta de WHOOP es la prueba de integración que falta. Hasta que la hagas, no des por verificado el flujo real. Detalle en [docs/WHOOP.md](docs/WHOOP.md).

## 1. Ejecutarlo en local (modo demo, sin credenciales)

Requisitos: Node.js 20 o superior (probado con Node 22) y npm.

```bash
npm install
npm run dev
```

Abre http://localhost:3000 y pulsa **«Explorar con datos de demostración»**. Los datos son ficticios (más de 12 meses, generados con semilla fija), se guardan solo en el `localStorage` de tu navegador y nunca se mezclan con datos reales.

Comprobaciones: `npm run check` (tipos + tests + build de producción).

## 2. Configurar el modo real

Copia `.env.example` a `.env.local` y rellénalo. **Nunca subas `.env.local` a Git.** Resumen de variables:

| Variable | Para qué |
|---|---|
| `APP_URL` | URL pública de la app |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Inicio de sesión con Google |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Persistencia (también acepta `KV_REST_API_URL`/`_TOKEN`) |
| `TOKEN_ENCRYPTION_KEY` | 32 bytes en base64 (`openssl rand -base64 32`). Cifra los tokens de WHOOP |
| `WHOOP_CLIENT_ID` / `WHOOP_CLIENT_SECRET` | Tu única app de desarrollador de WHOOP |
| `REGISTRATION_MODE`, `ALLOWED_EMAILS` | Registro abierto o solo por invitación |
| `CRON_SECRET` | Protege la sincronización diaria |
| `ALLOW_DEMO` | `true`/`false`. Por defecto el demo solo está disponible si **no** hay autenticación configurada |

Sin Redis, en producción la app se niega a guardar datos (error explícito) en lugar de usar memoria. El almacenamiento en memoria solo existe en desarrollo.

### 2.1 Autenticación (Google)

1. En [Google Cloud Console](https://console.cloud.google.com/) → *APIs y servicios* → *Credenciales* → *Crear credenciales* → *ID de cliente de OAuth* (aplicación web).
2. URI de redirección autorizados:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://TU-DOMINIO/api/auth/callback/google`
3. Copia el ID y el secreto a `AUTH_GOOGLE_ID` y `AUTH_GOOGLE_SECRET`. Genera `AUTH_SECRET`.

Solo se admiten cuentas de Google con correo verificado. La autenticación de Pulso es **independiente** de la autorización de WHOOP: iniciar sesión no da acceso a WHOOP, y desconectar WHOOP no cierra tu cuenta.

### 2.2 Crear la app de desarrollador de WHOOP

1. Entra en el [panel de desarrolladores de WHOOP](https://developer-dashboard.whoop.com) y crea una app (*Create App*).
2. **Redirect URL** (debe coincidir exactamente con la que usa Pulso):
   - Local: `http://localhost:3000/api/whoop/callback`
   - Producción: `https://TU-DOMINIO/api/whoop/callback`
3. Scopes que pide Pulso (solo lectura): `offline`, `read:recovery`, `read:cycles`, `read:sleep`, `read:workout`, `read:profile`, `read:body_measurement`.
4. (Opcional, recomendado) Webhook: en el panel, URL `https://TU-DOMINIO/api/whoop/webhook`. Pulso firma-verifica cada llamada y la rechaza si no valida. **La verificación de firma no se ha comprobado con un evento real**; ver docs/WHOOP.md.
5. Copia *Client ID* y *Client Secret* a `WHOOP_CLIENT_ID` y `WHOOP_CLIENT_SECRET`. Los usuarios nunca introducen claves.

**Límite importante:** una app nueva de WHOOP admite inicialmente un número reducido de usuarios (documentado: 10) hasta que WHOOP la apruebe. Ver §8.

### 2.3 Upstash Redis (vía Vercel)

- Opción A: en tu proyecto de Vercel → *Storage* / *Marketplace* → **Upstash Redis** → crear base de datos. Vercel rellena las variables automáticamente (`KV_REST_API_*` o `UPSTASH_REDIS_REST_*`; ambas se aceptan).
- Opción B: crea la base en [console.upstash.com](https://console.upstash.com) y copia URL y token REST a `.env.local` / variables de Vercel.

## 3. Desplegar en Vercel

1. Sube el proyecto a un repositorio Git (el `.gitignore` ya excluye secretos y `node_modules`).
2. En Vercel: *Add New → Project* → importa el repositorio. Framework: Next.js (se detecta).
3. Añade las variables de entorno de §2 (`APP_URL` = tu URL final) y conecta Upstash.
4. Despliega. Actualiza en Google y en WHOOP las redirect URL con la URL definitiva y vuelve a desplegar si cambió.
5. `vercel.json` programa una sincronización diaria (`/api/cron/sync`). Con `CRON_SECRET` definido, Vercel envía `Authorization: Bearer …` y la ruta lo exige.

## 4. Conectar tu cuenta real de WHOOP

1. Inicia sesión con Google. Completa o salta la bienvenida.
2. *Ajustes → Conexión con WHOOP → Conectar con WHOOP*. Acepta los permisos en WHOOP.
3. Pulso descarga el histórico por tramos (paginado, con respeto al límite de peticiones) y refleja el estado en la barra lateral. Puedes forzar una sincronización o desconectar (revoca el acceso en WHOOP y borra los tokens; opcionalmente borra los datos ya sincronizados).

## 5. Invitar usuarios

- `REGISTRATION_MODE=invite` y lista de correos en `ALLOWED_EMAILS` (separados por comas), o
- añadir correos en minúsculas al conjunto Redis `pulso:invites` desde la consola de Upstash: `SADD pulso:invites persona@ejemplo.com`.

Con `REGISTRATION_MODE=open`, cualquier cuenta de Google con correo verificado puede registrarse (y cada una conecta su propio WHOOP, sujeto al límite de WHOOP).

## 6. Seguridad en producción

Resumen (detalle en [docs/SECURITY.md](docs/SECURITY.md)):

- El identificador de usuario sale **solo** de la sesión del servidor; nunca de una petición del navegador.
- Tokens de WHOOP cifrados (AES-256-GCM) en Redis; nunca llegan al navegador.
- En producción con autenticación configurada, el modo demo no está disponible (`ALLOW_DEMO` en `false` por defecto) y no hay endpoints de salud sin autenticar.
- Cookies seguras, cabeceras de seguridad, validación con Zod, límite de peticiones, `state` en OAuth, webhook con firma obligatoria.
- Pon `ALLOW_DEMO=false` y `REGISTRATION_MODE=invite` si no quieres registro abierto.

## 7. Costes y límites gratuitos (verificados el 27/12/2026)

| Servicio | Límite gratuito relevante | Fuente |
|---|---|---|
| Upstash Redis (Free) | 500.000 comandos/mes, 256 MB de datos (algunas páginas indican 250 MB), 1 base gratuita por cuenta | upstash.com/pricing/redis y docs de Upstash |
| Upstash pago por uso | 0,20 USD por 100.000 comandos; almacenamiento 0,25 USD/GB | upstash.com/docs/redis/overall/billing |
| Vercel Hobby, cron | Mínimo una ejecución al día, con precisión dentro de la hora | vercel.com/docs/cron-jobs/usage-and-pricing |
| Vercel Hobby, funciones | Duración máxima 300 s | vercel.com/docs/plans/hobby |
| WHOOP API | 100 peticiones/min y 10.000/día por cliente; app nueva limitada a 10 miembros hasta aprobación | developer.whoop.com (ver docs/WHOOP.md) |

Notas honestas:

- Los precios y límites cambian: **compruébalos en las páginas oficiales antes de desplegar.** La licencia de uso del plan Hobby de Vercel (uso no comercial) también debe revisarse en sus términos; no la he verificado.
- Estimación (no medida) de uso de Redis: unos pocos usuarios con uso diario caben holgadamente en 500.000 comandos/mes. Si muchos usuarios abren la app a menudo, el consumo crece; el plan de pago por uso cuesta céntimos a esa escala.
- Con el cron diario de Hobby, los datos nuevos llegan por el webhook (si lo configuras) o al pulsar «Sincronizar». Más frecuencia exige Vercel Pro o un programador externo.

## 8. Pedir aprobación a WHOOP para más de 10 usuarios

Según la documentación de WHOOP, las apps nuevas tienen un límite de miembros hasta que WHOOP las aprueba desde el panel de desarrolladores. WHOOP pide, entre otras cosas, haber probado la app con al menos un miembro, datos de contacto, una política de privacidad y cumplir sus guías de diseño. Los plazos de respuesta no están garantizados. Antes de solicitarlo: publica una política de privacidad propia y revisa las condiciones de la API de WHOOP. Pulso no incluye política de privacidad legal: **debes redactarla tú**.

## 9. Estructura

```
src/app/            páginas (App Router) y rutas API
src/components/     UI, editor de paneles, widgets, gráficos
src/lib/analytics/  estadística y analítica determinista
src/lib/dashboard/  catálogo de widgets, vistas por defecto, editor (reducer)
src/lib/demo/       generador de datos ficticios
src/lib/server/     auth/sesión, Redis, cifrado, WHOOP (OAuth, sync, webhook)
src/lib/i18n/       diccionarios es/en
tests/              tests (vitest)
docs/               WHOOP.md, SECURITY.md
```

Almacenamiento: interfaz `StorageAdapter` (`src/lib/server/storage/adapter.ts`) con implementaciones Redis y memoria; añadir Postgres en el futuro implica escribir otro adaptador.

## 10. Limitaciones conocidas

- La integración real con WHOOP, Google y Upstash no se ha probado de extremo a extremo (ver arriba).
- Sin PKCE (no localizado en la documentación de WHOOP); se usa `state` + secreto de cliente.
- Asignación de días: sueño y recuperación al día local de despertar; ciclo al día de inicio. Es una convención mía, no documentada por WHOOP.
- La pantalla de inicio de sesión está solo en español.
- Sin ESLint; componentes de UI escritos a mano (estilo shadcn, sin el CLI).
- Los paneles se editan con ratón/táctil y teclado básico; no se ha hecho una auditoría de accesibilidad completa.
- Datos demo: solo en el navegador. Cambiar de dispositivo en demo no conserva cambios.
- «Informe PDF» se hace con la impresión del navegador.
