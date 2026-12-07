# GimApp — Documentación Técnica y Guía de Aprendizaje

**GimApp** es la plataforma integral del gimnasio **GigaFit Gim** (Manta, Ecuador). Centraliza en un solo ecosistema la **app móvil/web para clientes**, el **panel web administrativo** y una **API REST en Laravel** conectada a **Supabase** (PostgreSQL + Storage).

> **Documentación modular:** Para mantener la lectura ordenada y sin un archivo interminable, cada parte del sistema está explicada aparte en las guías de [`docs/`](docs/):
>
> | Guía | Qué encontrarás dentro |
> | :--- | :--- |
> | **[1. Proyecto, Arquitectura y Estructura](docs/01-proyecto-y-estructura.md)** | Qué resuelve el sistema, tecnologías, cómo se conectan los módulos y mapa detallado de carpetas y archivos. |
> | **[2. Backend y Rutas (Routes)](docs/02-backend-y-rutas.md)** | Middlewares (`CORS`, `Sanctum`, `super_admin`) y catálogo completo de todas las rutas reales en `routes/api.php` y `routes/web.php`. |
> | **[3. APIs, Flujos y Ejemplos](docs/03-apis-flujos-y-ejemplos.md)** | Clientes API del Admin y Móvil, manejo de errores y caché, integración con Google/Supabase y flujos paso a paso con ejemplos reales. |
> | **[4. Base de Datos y Modelos](docs/04-base-de-datos-y-modelos.md)** | Conexión con Supabase PostgreSQL, todas las tablas, modelos Eloquent, relaciones y ejemplos CRUD. |
> | **[5. Instalación, Ejecución y Conceptos](docs/05-instalacion-y-conceptos.md)** | Pasos exactos para correr el proyecto (con backend en la nube o 100% local), comprobación y glosario didáctico. |

---

## 1. Descripción General del Proyecto

- **¿Qué es?** Un sistema completo para gestionar un gimnasio y su tienda interna.
- **¿Qué problema resuelve?** Reemplaza el control manual de membresías, validación de comprobantes bancarios, inventario de productos, pases diarios y métricas financieras por un flujo digital unificado.
- **Funcionalidades principales:**
  - **Clientes (`GymAppFrontend`):** registro con verificación por correo, login tradicional o con Google, recuperación de contraseña, exploración de catálogo y banners, carrito de compras, subida de comprobantes para pedidos y suscripciones, historial, notificaciones y perfil.
  - **Administradores (`GymAppAdmin`):** dashboard de métricas e ingresos, aprobación/rechazo/renovación de suscripciones, aprobación de pedidos (con descuento automático de `stock`), CRUD de productos/categorías/planes/banners, reportes diarios y mensuales, gestión de usuarios y configuración de cuentas bancarias.
- **Tecnologías:**
  - **Backend ([`GymAppBackend/`](GymAppBackend/)):** PHP `^8.2`, Laravel `^12.0`, Laravel Sanctum `^4.3` (Bearer Tokens), Spatie Laravel Permission `^6.24` (roles y permisos), League Flysystem AWS S3 / `SupabaseStorage` (`cURL`).
  - **Panel Web ([`GymAppAdmin/`](GymAppAdmin/)):** React `^19.2.7`, Vite `^8.1.1`, React Router DOM `^7.18.1`, Lucide React, `html5-qrcode`.
  - **App Móvil ([`GymAppFrontend/`](GymAppFrontend/)):** React Native `0.81.5`, Expo `^54.0.33`, React Navigation `^6.x`, Axios, AsyncStorage, `expo-image`, `expo-image-picker`, `expo-auth-session`.
  - **Nube:** **Render** ejecuta la API Laravel (`https://gimapp.onrender.com/api`) y **Supabase** aloja la base de datos PostgreSQL y las imágenes (bucket `gym-images`).

```
[ App Móvil (Expo) ] ──┐
                       ├──▶ [ Backend Laravel en Render ] ──▶ [ Supabase PostgreSQL + Storage ]
[ Panel Web (Vite) ] ──┘
```

📖 *Detalle completo en [docs/01-proyecto-y-estructura.md](docs/01-proyecto-y-estructura.md).*

---

## 2. Estructura Resumida del Repositorio

```text
c:\GimApp\
├── .github/workflows/supabase-keepalive.yml  # Cron cada 12h para mantener activos Render y Supabase
├── .gitignore                                # Excluye vendor/, node_modules/, .env, .env.js
├── EjecucionDelProyecto.md                   # Guía rápida de arranque
├── Guia_Dependencias_GimApp.pdf              # Ficha técnica de dependencias
├── netlify.toml                              # Configuración de despliegue para GymAppAdmin
├── README.md                                 # Esta guía principal
├── docs/                                     # Documentación modular por tema
├── GymAppBackend/                            # API REST en Laravel 12
│   ├── routes/api.php                        # Definición de todas las rutas /api/*
│   ├── app/Http/Controllers/Api/             # Lógica de negocio por módulo
│   ├── app/Http/Middleware/                  # CORS, AdminMiddleware, SuperAdminMiddleware
│   ├── app/Models/                           # 16 modelos Eloquent (User, Subscription, Order, etc.)
│   ├── app/Services/SupabaseStorage.php      # Subida de imágenes a Supabase Storage
│   └── database/migrations/                  # Esquema completo de la base de datos
├── GymAppAdmin/                              # Panel web administrativo (React + Vite)
│   ├── src/api/client.js                     # Cliente HTTP (apiFetch) con caché y Bearer token
│   ├── src/App.jsx                           # Rutas del panel web (/suscripciones, /pedidos, etc.)
│   └── src/pages/                            # Pantallas del panel administrativo
└── GymAppFrontend/                           # App móvil/web (React Native + Expo)
    ├── set_backend_ip.js                     # Detecta IP Wi-Fi local y genera .env.js
    ├── src/services/                         # api.js, orderService.js, subscriptionService.js, etc.
    ├── src/context/                          # AuthContext, CartContext, NotificationContext, ThemeContext
    └── src/screens/                          # Pantallas de auth y de cliente
```

📖 *Explicación archivo por archivo en [docs/01-proyecto-y-estructura.md](docs/01-proyecto-y-estructura.md).*

---

## 3. Rutas Principales (`GymAppBackend/routes/api.php`)

Todas las rutas de `routes/api.php` responden bajo el prefijo `/api`:

- **Públicas (sin token):** `POST /api/login`, `POST /api/register/request-code`, `POST /api/register`, `POST /api/auth/google`, `POST /api/password/*`, `GET /api/categories`, `GET /api/categories/{id}/products`, `GET /api/subscription/plans`, `GET /api/banners/active`, `GET /api/offers/active`, `GET /api/settings/public`, `GET /api/ping`.
- **Autenticadas (`auth:sanctum`):**
  - Cliente: `GET /api/home`, `/api/profile*`, `/api/notifications*`, `/api/subscription/*`, `/api/orders*`.
  - Admin/Trainer: `/api/trainer/subscriptions*`, `/api/admin/orders*`, `/api/admin/categories`, `/api/admin/products`, `/api/admin/subscription-plans`, `/api/admin/promotions`, `/api/admin/banners*`, `/api/admin/reports/*`, `/api/admin/metrics`, `/api/admin/users*`, `/api/admin/roles*`.
- **Doble protección (`auth:sanctum` + `super_admin`):** `PUT /api/admin/users/{id}`, `POST /api/admin/users/{id}/cancel-subscription`, `/api/admin/locations`, `/api/admin/offers`, `GET/POST /api/admin/settings`.

> **Hallazgo del código:** Existe `CheckinController.php` en el backend, pero **no hay ninguna ruta registrada** en `routes/api.php` que lo invoque actualmente.

📖 *Listado completo con métodos HTTP, entradas, salidas y controladores en [docs/02-backend-y-rutas.md](docs/02-backend-y-rutas.md).*

---

## 4. APIs y Flujo Completo

1. El usuario interactúa en [`GymAppFrontend`](GymAppFrontend/) o [`GymAppAdmin`](GymAppAdmin/).
2. El cliente HTTP correspondiente (`api.js` / `orderService.js` / `subscriptionService.js` en móvil, o `apiFetch` en `GymAppAdmin/src/api/client.js`) envía una petición JSON o `FormData` con `Authorization: Bearer <token>`.
3. En Laravel, `CorsMiddleware` permite la petición y `auth:sanctum` identifica al usuario.
4. El **Controlador** valida los datos, consulta/actualiza **Supabase PostgreSQL** mediante los **Modelos Eloquent** (y sube archivos a **Supabase Storage** si hay imágenes).
5. El backend responde JSON (`200`/`201` si tuvo éxito, `401`/`403`/`422`/`500` si hubo error) y el frontend actualiza su estado, caché y pantalla.

📖 *Ejemplos de peticiones, respuestas reales y flujos completos en [docs/03-apis-flujos-y-ejemplos.md](docs/03-apis-flujos-y-ejemplos.md).*

---

## 5. Base de Datos y Modelos

- **Motor:** PostgreSQL alojado en **Supabase** en producción (`render.yaml`), con soporte SQLite/MySQL/PostgreSQL vía Laravel (`config/database.php`).
- **Tablas principales:** `users`, `subscription_plans`, `subscriptions`, `categories`, `products`, `orders`, `daily_incomes`, `notifications`, `promotional_banners`, `settings`, `offers`, `promotions`, `locations`, `checkins`, además de las tablas de `personal_access_tokens` (Sanctum), `roles`/`permissions` (Spatie) y `password_reset_codes`.

> **Dato no visible en el repo:** Los valores reales de producción (`DB_HOST`, `DB_PASSWORD`, `SUPABASE_SERVICE_KEY`, `MAIL_*`) no están guardados en el código fuente por seguridad; se configuran directamente en el panel de Render.

📖 *Esquema completo, relaciones y operaciones CRUD en [docs/04-base-de-datos-y-modelos.md](docs/04-base-de-datos-y-modelos.md).*

---

## 6. Arranque Rápido (Conectado al Backend en Render)

Si el backend ya está corriendo en Render + Supabase:

```powershell
# Terminal 1: Panel Admin (http://localhost:5173/)
cd GymAppAdmin
npm install
# Asegúrate de tener VITE_API_BASE_URL=https://gimapp.onrender.com/api en .env.local
npm run dev

# Terminal 2: App Móvil / Expo (http://localhost:8081)
cd GymAppFrontend
npm install
node set_backend_ip.js
$env:EXPO_PUBLIC_API_URL="https://gimapp.onrender.com/api"
npm start
```

- **Comprobar backend en la nube:** abre `https://gimapp.onrender.com/api/ping` (debe responder `"status": "ok"` y `"database": "connected"`).

📖 *Guía completa de instalación (incluyendo modo backend 100% local) y glosario de conceptos en [docs/05-instalacion-y-conceptos.md](docs/05-instalacion-y-conceptos.md).*
