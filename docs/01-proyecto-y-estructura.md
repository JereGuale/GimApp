# 1. Descripción del Proyecto, Arquitectura y Estructura

Este documento explica qué es **GimApp**, qué problema resuelve, qué tecnologías utiliza y cómo está organizado cada archivo importante dentro del repositorio.

---

## ¿Qué es GimApp y cuál es su objetivo?

**GimApp** es una plataforma integral para la gestión comercial y administrativa del gimnasio **GigaFit Gim** (Manta, Ecuador). Está diseñada para conectar en un mismo sistema a:

1. **Clientes del gimnasio** (desde la aplicación móvil o web con React Native + Expo).
2. **Administradores y entrenadores** (desde el panel web administrativo con React + Vite).

### ¿Qué problema resuelve?
Antes de un sistema así, un gimnasio suele gestionar membresías, comprobantes de transferencia bancaria, ventas de suplementos/productos, pases diarios e inventario de forma manual (cuadernos, hojas de cálculo o mensajes sueltos). **GimApp centraliza todo**:

- El cliente consulta el catálogo de productos, planes de suscripción y banners promocionales desde su celular.
- El cliente sube su comprobante de transferencia bancaria (tanto para suscripciones como para pedidos de productos).
- El administrador recibe notificaciones, revisa el comprobante y aprueba o rechaza la solicitud con un clic.
- El sistema actualiza automáticamente el stock de productos, calcula fechas de vencimiento de membresías, genera reportes diarios/mensuales y muestra métricas en tiempo real.

---

## Funcionalidades Reales del Sistema

Basado en el código fuente actual:

### En la App de Clientes (`GymAppFrontend`)
- **Autenticación de usuarios:** registro con código de verificación enviado por correo (`/register/request-code` + `/register`), inicio de sesión con correo o nombre de usuario (`/login`), inicio de sesión con Google (`/auth/google`) y recuperación de contraseña en 3 pasos (`/password/*`).
- **Inicio y catálogo:** carrusel de banners promocionales activos, exploración de categorías y productos (con soporte de variantes/opciones y detalle de producto).
- **Carrito y pedidos de productos:** carrito persistente en el dispositivo (`CartContext`), creación de pedidos con datos de facturación (`/orders`), subida de comprobante de transferencia (`/orders/{id}/upload-receipt`) y seguimiento en *Mis Compras* (`/orders/my`).
- **Suscripciones (membresías):** visualización de planes activos, solicitud de suscripción (`/subscription/subscribe`), subida de comprobante (`/subscription/{id}/upload-receipt`), consulta del estado actual (`/subscription/my`) e historial (`/subscription/history`).
- **Perfil y notificaciones:** edición de datos personales y facturación (con límite de 60 días para cambiar nombre o username), cambio de contraseña, subida de foto de perfil redimensionada a `400x400` px (`/profile/photo`) y campana de notificaciones (`/notifications`).

### En el Panel de Administración (`GymAppAdmin`)
- **Dashboard de métricas (`/admin/metrics`):** ingresos mensuales y semanales, ingresos del día, gráfico diario semanal, suscripciones activas y por vencer, conteo de solicitudes y pedidos pendientes.
- **Gestión de suscripciones (`/trainer/subscriptions`):** aprobar, rechazar, renovar manualmente, crear suscripciones manuales, editar notas, teléfono o datos del cliente y eliminar suscripciones.
- **Gestión de pedidos (`/admin/orders`):** aprobar (descuenta `stock` automáticamente), rechazar, cambiar estado (`pending`, `approved`, `processing`, `shipped`, `completed`, `rejected`) y eliminar pedidos.
- **Catálogo (`/admin/categories`, `/admin/products`, `/admin/subscription-plans`, `/admin/banners`):** CRUD completo de categorías, productos (con múltiples imágenes subidas a Supabase Storage), planes de membresía y banners promocionales.
- **Reportes (`/admin/reports/*`):** ingresos diarios por pases del día (`daily_incomes`), creación rápida de cliente + suscripción manual desde reportes y reporte mensual de suscripciones.
- **Usuarios, bancos y ajustes (`/admin/users`, `/admin/settings`):** búsqueda y gestión de usuarios (activar/suspender, cambiar rol, cancelar suscripción) y configuración pública de cuentas bancarias y ajustes del gimnasio (`scope = public`).

---

## Tecnologías y Cómo se Relacionan las Partes

El sistema se divide en **3 carpetas de código** + **2 servicios en la nube**:

```
┌─────────────────────────┐       HTTPS / JSON        ┌─────────────────────────────┐
│  App Móvil / Web        │ ─────────────────────────▶│                             │
│  (GymAppFrontend)       │                           │   Backend API en Render     │
│  React Native + Expo    │                           │   (GymAppBackend)           │
└─────────────────────────┘                           │   PHP 8.2+ / Laravel 12     │
                                                      │   Sanctum + Spatie RBAC     │
┌─────────────────────────┐       HTTPS / JSON        │                             │
│  Panel Administrativo   │ ─────────────────────────▶│  https://gimapp.onrender.com│
│  (GymAppAdmin)          │                           └──────────────┬──────────────┘
│  React 19 + Vite 8      │                                          │
└─────────────────────────┘                          ┌───────────────┴───────────────┐
                                                     ▼                               ▼
                                      ┌──────────────────────────┐    ┌──────────────────────────┐
                                      │  Supabase PostgreSQL     │    │  Supabase Storage        │
                                      │  (Base de datos)         │    │  (Bucket: gym-images)    │
                                      └──────────────────────────┘    └──────────────────────────┘
```

1. **`GymAppAdmin`** (desplegable en Vercel/Netlify) y **`GymAppFrontend`** (Expo Go / Web) son **interfaces de usuario**. No se conectan directamente a la base de datos.
2. Ambas envían peticiones HTTP (JSON o `FormData` para imágenes) a la API de **`GymAppBackend`** (alojada en **Render**).
3. **Render (Laravel)** autentica al usuario mediante tokens **Bearer (Sanctum)**, valida datos, ejecuta reglas de negocio y consulta o modifica las tablas en **Supabase PostgreSQL**.
4. Cuando se sube una imagen (foto de perfil, producto o comprobante de pago), Laravel la envía por HTTP (`cURL`) al bucket `gym-images` de **Supabase Storage** y guarda la URL pública en la base de datos.

> **Nota sobre automatización:** En `.github/workflows/supabase-keepalive.yml` existe un flujo de GitHub Actions que llama cada 12 horas a `GET https://gimapp.onrender.com/api/ping` (y respaldo `/api/categories`) para mantener activos tanto el servicio de Render como la base de datos en Supabase.

---

## Estructura de Carpetas y Archivos Relevantes

### Raíz del repositorio (`c:\GimApp`)

| Archivo / Carpeta | Función |
| :--- | :--- |
| `.gitignore` | Define qué archivos no se suben a Git (`node_modules/`, `vendor/`, `.env`, `.env.js`, cachés). |
| `EjecucionDelProyecto.md` | Notas rápidas originales de ejecución local y despliegue. |
| `Guia_Dependencias_GimApp.pdf` | Documento técnico con el resumen de librerías del proyecto. |
| `netlify.toml` | Configuración para desplegar `GymAppAdmin` en Netlify con `VITE_API_BASE_URL` apuntando a Render. |
| `.github/workflows/supabase-keepalive.yml` | Cron de GitHub Actions cada 12 horas para evitar suspensión por inactividad en Render/Supabase. |
| `GymAppBackend/` | API REST en Laravel 12 (lógica de negocio, base de datos, autenticación, almacenamiento). |
| `GymAppAdmin/` | Panel web administrativo en React + Vite. |
| `GymAppFrontend/` | Aplicación móvil (Android/iOS/Web) en React Native + Expo. |

---

### 1. Backend (`GymAppBackend/`)

| Ruta | Qué hace |
| :--- | :--- |
| `routes/api.php` | **Archivo central de rutas API.** Define todos los endpoints públicos y protegidos bajo `/api/*`. |
| `routes/web.php` | Ruta web raíz (`/`) que devuelve la vista `welcome`. |
| `bootstrap/app.php` | Configura rutas, registra `CorsMiddleware`, alias `admin` / `super_admin` y respuestas JSON `401`. |
| `app/Http/Middleware/` | Filtros de entrada: `CorsMiddleware.php`, `AdminMiddleware.php`, `SuperAdminMiddleware.php`. |
| `app/Http/Controllers/Api/` | **Lógica de negocio** dividida por módulo (`AuthController`, `OrderController`, `SubscriptionController`, `TrainerSubscriptionController`, `ProductController`, `ReportController`, `SuperAdminMetricsController`, etc.). |
| `app/Http/Controllers/AdminPanelRolesController.php` | Gestión de roles y matriz de permisos con Spatie. |
| `app/Models/` | Modelos Eloquent (`User`, `Subscription`, `SubscriptionPlan`, `Order`, `Product`, `Category`, `DailyIncome`, `Notification`, `PromotionalBanner`, `Setting`, `Offer`, `Promotion`, `Location`, `Checkin`, `Role`, `Permission`). |
| `app/Services/SupabaseStorage.php` | Cliente cURL que sube imágenes binarias/archivos al bucket `gym-images` de Supabase Storage. |
| `config/database.php` y `config/supabase.php` | Conexiones de base de datos (`sqlite` por defecto en `.env.example`, `pgsql` en Render) y parámetros de Supabase Storage. |
| `database/migrations/` | Historial de creación y actualización de todas las tablas de la base de datos. |
| `database/seeders/` | Scripts para crear roles, permisos y usuarios iniciales (`AdminTrainerSeeder`, `RolePermissionSeeder`, etc.). |
| `Dockerfile`, `render.yaml`, `fly.toml`, `build.sh` | Archivos de despliegue en contenedores/nube (Render y Fly.io). |
| `.env.example` | Plantilla de variables de entorno del backend. |

---

### 2. Panel Administrativo (`GymAppAdmin/`)

| Ruta | Qué hace |
| :--- | :--- |
| `package.json` | Dependencias (`react`, `react-router-dom`, `lucide-react`, `html5-qrcode`, `vite`). |
| `vite.config.js` | Configuración del empaquetador Vite y separación de chunks (`vendor-react`, `vendor-icons`). |
| `.env.production` | Define `VITE_API_BASE_URL=https://gimapp.onrender.com/api` para compilación de producción. |
| `src/main.jsx` y `src/App.jsx` | Punto de entrada y enrutador React (`BrowserRouter` con carga perezosa `lazy()` por página). |
| `src/api/client.js` | **Cliente HTTP central (`apiFetch`)**: añade el token `admin_token`, maneja caché en memoria + `localStorage` y errores `401`. |
| `src/context/AuthContext.jsx` | Estado global de sesión del administrador (`admin_user`, `admin_token` en `localStorage`). |
| `src/context/ThemeContext.jsx` | Manejo de tema claro/oscuro en el panel. |
| `src/components/Layout.jsx` | Barra lateral de navegación, cabecera, campana de notificaciones (polling cada 10s) y selector de tema. |
| `src/pages/` | Pantallas del panel: `Login`, `Dashboard`, `Subscriptions`, `Orders`, `SubscriptionPlans`, `Users`, `Categories`, `Products`, `Banners`, `Reports`, `Banks`, `Settings`. |

---

### 3. Aplicación Móvil (`GymAppFrontend/`)

| Ruta | Qué hace |
| :--- | :--- |
| `package.json` | Dependencias (`expo`, `react-native`, `@react-navigation/*`, `axios`, `async-storage`, `expo-image`, `expo-image-picker`, etc.). |
| `App.js` | Raíz de la app: envuelve `AppErrorBoundary`, `AuthProvider`, `ThemeProvider`, `CartProvider`, `NotificationProvider` y `NavigationContainer`. |
| `set_backend_ip.js` | Script Node.js que detecta la IP Wi-Fi local (`192.168.x.x`) y genera `.env.js` automáticamente. |
| `.env` y `.env.js` | Variables de Expo (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_API_URL`) e IP local (`DEV_BACKEND_IP`). |
| `src/navigation/RootNavigator.js` | Navegador principal (`Stack`): decide entre `UserTabs`, `Cart` y pantallas de autenticación (`Login`, `Register`, `ForgotPassword`). |
| `src/navigation/UserTabs.js` | Barra de navegación inferior (`Inicio`, `Suscripción`, `Mis Compras`, `Perfil`) + cabecera con notificaciones y carrito. |
| `src/services/` | Comunicación con la API: `api.js`, `subscriptionService.js`, `orderService.js`, `notificationService.js`, `passwordResetService.js`, `googleAuth.js`. |
| `src/context/` | Estados globales: `AuthContext.js`, `CartContext.js`, `NotificationContext.js`, `ThemeContext.js`. |
| `src/screens/auth/` y `src/screens/user/` | Pantallas de login/registro/recuperación y pantallas de usuario (inicio, categorías, detalle de producto, carrito, suscripción, compras, perfil). |
| `src/lib/supabase.js` | Archivo presente con `createClient`, pero **no está importado** en ninguna pantalla o servicio actual (todo pasa por el backend Laravel). |
