# 3. APIs, Flujos Completos y Ejemplos Prácticos

Este documento explica cómo los frontends (`GymAppAdmin` y `GymAppFrontend`) consumen las APIs del backend, cómo manejan errores y caché, y qué ocurre paso a paso cuando usas las funciones principales del sistema.

---

## 1. Las APIs del Proyecto

El proyecto cuenta con **una API REST propia** (Laravel) y **dos servicios externos** con los que se integra:

| API / Servicio | Quién la consume | Archivo principal | Función |
| :--- | :--- | :--- | :--- |
| **API REST de GimApp (Laravel)** | `GymAppAdmin` y `GymAppFrontend` | `GymAppBackend/routes/api.php` | Toda la lógica del gimnasio: login, catálogo, pedidos, suscripciones, notificaciones, métricas y reportes. |
| **Supabase Storage REST API** | `GymAppBackend` (servidor) | `GymAppBackend/app/Services/SupabaseStorage.php` | Almacena imágenes en `POST {projectUrl}/storage/v1/object/{bucket}/{path}` usando `SUPABASE_SERVICE_KEY` (con fallback a `storage/app/public` si no está configurada). |
| **Google OAuth 2.0** | `GymAppFrontend` + `AuthController@googleAuth` | `GymAppFrontend/src/services/googleAuth.js` | Abre el login de Google (`accounts.google.com/o/oauth2/v2/auth`), consulta `/oauth2/v3/userinfo` y verifica el `id_token` en `oauth2.googleapis.com/tokeninfo`. |

### ¿Cómo decide el Frontend a qué URL conectarse?

1. **En `GymAppAdmin/src/api/client.js` (líneas 1–5):**
   ```js
   const API_BASE = import.meta.env.VITE_API_BASE_URL || `http://${DEV_IP}:8000/api`;
   ```
   - Si existe `VITE_API_BASE_URL` (como en `.env.production`, `netlify.toml` o `.env.local`), usa esa URL (`https://gimapp.onrender.com/api`).
   - Si no existe, apunta al puerto `8000` local (`http://127.0.0.1:8000/api`).

2. **En `GymAppFrontend/src/services/api.js` (líneas 6–22):**
   ```js
   const PRODUCTION_URL = 'https://gimapp.onrender.com/api';
   export const API_URL = !__DEV__ ? PRODUCTION_URL : (process.env.EXPO_PUBLIC_API_URL || `http://${DEV_BACKEND_IP}:8000/api`);
   ```
   - En compilación final (`!__DEV__`), usa siempre `PRODUCTION_URL`.
   - En desarrollo (`__DEV__`), usa `EXPO_PUBLIC_API_URL` si está definida; si no, usa `DEV_BACKEND_IP` (generado en `.env.js` por `set_backend_ip.js`, o la IP LAN detectada desde Expo / `window.location.hostname` en web) en el puerto `8000`.

---

## 2. Cómo se realizan las peticiones, caché y manejo de errores

### En el Panel Admin (`GymAppAdmin/src/api/client.js`)
Toda comunicación pasa por `apiFetch(path, options)`:
- **Cabeceras automáticas:** añade `Accept: application/json`, `Authorization: Bearer <admin_token>` (leído de `localStorage`), y `Content-Type: application/json` (excepto si el cuerpo es `FormData`, para permitir subida de imágenes).
- **Caché inteligente (Stale-While-Revalidate) en `GET`:**
  - Si un dato tiene menos de **10 segundos** (`FRESH_TTL`), lo devuelve al instante desde memoria (`memoryCache`) o `localStorage` (`apicache_*`).
  - Si tiene entre 10 segundos y **10 minutos** (`STALE_TTL`), muestra el dato guardado al instante y lo actualiza en segundo plano (`_revalidate`).
  - También deduplica peticiones simultáneas al mismo endpoint (`pendingRequests`).
  - Cuando haces una mutación (`POST`, `PUT`, `DELETE`), `_bustRelated(path)` borra las cachés relacionadas y `/admin/metrics`.
- **Prefetch al iniciar sesión:** en `GymAppAdmin/src/pages/Login.jsx`, justo después del login llama a `prefetchEndpoints([...])` para precargar métricas, usuarios, suscripciones, pedidos, categorías, productos, planes y banners.
- **Manejo de errores:**
  - Si el servidor responde `401`, borra `admin_token` y `admin_user`, limpia la caché y redirige a `/login`.
  - Si `!res.ok`, extrae `data.message` o aplana `data.errors` y lanza un `Error(msg)`.

### En la App Móvil (`GymAppFrontend/src/services/*.js`)
La app usa `fetch` y `axios` según el módulo, todos apuntando a `API_URL`:
- `api.js`: funciones base (`authLogin`, `authRegister`, `requestRegistrationCode`, `authGoogle`, `CategoryService`, `SubscriptionService`, `OfferService`, `BannerService`) + `PersistentCache` (memoria + `AsyncStorage` con prefijo `@fast_cache_` y TTL de 5 minutos para carga instantánea).
- `subscriptionService.js`: `SubscriptionAPI` (`getMySubscription`, `getSubscriptionHistory`, `createSubscription`, `uploadReceipt`) y `SubscriptionPlanAPI.getPlans()`.
- `orderService.js`: `OrderAPI` (`createOrder`, `uploadReceipt`, `getMyOrders`).
- `notificationService.js`: `NotificationAPI` (notificaciones + polling cada 10s en `NotificationContext.js`) y `ProfileAPI` (perfil, contraseña y subida de foto redimensionada a `400x400` con `expo-image-manipulator`).
- `passwordResetService.js`: `PasswordResetAPI` (`requestResetCode`, `verifyResetCode`, `resetPassword`).
- `googleAuth.js`: `performGoogleSignIn()` usando `expo-web-browser` + `expo-auth-session`.

> Todos los servicios móviles devuelven objetos uniformes del tipo `{ success: true, data, message }` o `{ success: false, error }` capturando `error.response?.data` para mostrar mensajes amigables en pantalla.

---

## 3. Ejemplos Reales de Peticiones y Respuestas

### Ejemplo A: Inicio de sesión (`POST /api/login`)
**Petición (desde `Login.jsx` o `api.js`):**
```json
POST /api/login
Content-Type: application/json
Accept: application/json

{
  "email": "admin@fitness.com",
  "password": "password123"
}
```
**Respuesta exitosa (`200 OK` desde `AuthController@login`):**
```json
{
  "user": {
    "id": 1,
    "name": "Panel Admin",
    "email": "admin@fitness.com",
    "role": "admin",
    "profile_photo_url": null
  },
  "token": "1|aBcDeFgHiJkLmNoPqRsTuVwXyZ...",
  "roles": [{ "id": 1, "name": "admin", "permissions": [] }],
  "permissions": []
}
```
**Si las credenciales fallan (`401`):**
```json
{ "message": "Invalid credentials" }
```

### Ejemplo B: Crear un pedido con productos (`POST /api/orders`)
**Petición (desde `OrderAPI.createOrder`):**
```json
POST /api/orders
Authorization: Bearer 1|aBcDeFg...
Content-Type: application/json

{
  "items": [
    { "product_id": 4, "quantity": 2, "selected_option": "Chocolate" }
  ],
  "payment_method": "transfer",
  "notes": "Retiro en la tarde",
  "billing_name": "Carlos Pérez",
  "billing_phone": "0991234567",
  "shipping_method": "local"
}
```
**Respuesta (`201 Created` desde `OrderController@store`):**
```json
{
  "message": "Pedido creado. Suba su comprobante de pago para procesarlo.",
  "order": {
    "id": 18,
    "user_id": 12,
    "status": "pending",
    "payment_method": "transfer",
    "total": "70.00",
    "items": [
      {
        "product_id": 4,
        "name": "Proteína Whey",
        "price": 35,
        "quantity": 2,
        "selected_option": "Chocolate",
        "line_total": 70
      }
    ]
  }
}
```

---

## 4. Flujo Completo de Funcionamiento (Paso a Paso Real)

### Caso práctico: Un cliente paga una suscripción y el Admin la aprueba

1. **Acción del usuario (App Móvil):**
   En [`GymAppFrontend/src/screens/user/SubscriptionScreen.js`](file:///c:/GimApp/GymAppFrontend/src/screens/user/SubscriptionScreen.js), el cliente elige un plan, confirma sus datos de facturación y sube la foto del comprobante bancario.
2. **El frontend procesa los datos:**
   - `SubscriptionAPI.createSubscription(planId, 'transfer', {}, billingData)` en [`subscriptionService.js`](file:///c:/GimApp/GymAppFrontend/src/services/subscriptionService.js) envía `POST /api/subscription/subscribe`.
   - Luego `SubscriptionAPI.uploadReceipt(subscriptionId, imageUri)` construye un `FormData` con el campo `receipt` (convirtiendo a `File` en web o `{ uri, type, name }` en móvil) y envía `POST /api/subscription/{id}/upload-receipt`.
3. **Ruta y Controlador en Laravel:**
   - En [`routes/api.php`](file:///c:/GimApp/GymAppBackend/routes/api.php), `auth:sanctum` valida el Bearer Token del cliente.
   - `SubscriptionController@store` verifica que no exista otra suscripción `active` o `pending` y guarda la suscripción en estado `pending`.
   - `SubscriptionController@uploadReceipt` verifica que la suscripción pertenezca al usuario y valida que la imagen pese máximo `5120` KB (`5 MB`).
4. **Almacenamiento en la nube y Base de Datos:**
   - `SupabaseStorage::uploadFile()` sube la imagen al bucket `gym-images` bajo `receipts/sub_{id}_{time}_{uniqid}.{ext}` y devuelve la URL pública.
   - El modelo `Subscription` actualiza `payment_receipt` con esa URL, borra las cachés `trainer_subscriptions_all` y `admin_dashboard_metrics_v2`, y ejecuta `Notification::notifyAdmins($subscription)` para crear una fila en `notifications` para cada usuario con rol `admin` o `super_admin`.
5. **El Panel Admin recibe la solicitud:**
   - En [`GymAppAdmin/src/components/Layout.jsx`](file:///c:/GimApp/GymAppAdmin/src/components/Layout.jsx), el polling cada 10 segundos a `GET /api/notifications` muestra la nueva alerta al administrador.
   - En [`GymAppAdmin/src/pages/Subscriptions.jsx`](file:///c:/GimApp/GymAppAdmin/src/pages/Subscriptions.jsx), el admin ve la imagen del comprobante (`receipt_url`) y hace clic en **Aprobar**.
6. **Aprobación y reflejo final:**
   - `apiFetch('/trainer/subscriptions/{id}/approve', { method: 'POST' })` ejecuta `TrainerSubscriptionController@approve`.
   - `Subscription::approve($adminId)` cambia `status` a `'active'`, fija `starts_at = now()` y `ends_at = now()->addDays($months * 30)`, y `Notification::notifyUser($subscription, 'active')` avisa al cliente.
   - Cuando el cliente abre su app, `GET /api/subscription/my` devuelve su membresía activa con los días restantes.

---

### Otros ejemplos rápidos y archivos que intervienen

- **Aprobar una compra y descontar inventario:**
  - Móvil: [`CartScreen.js`](file:///c:/GimApp/GymAppFrontend/src/screens/user/CartScreen.js) → [`orderService.js`](file:///c:/GimApp/GymAppFrontend/src/services/orderService.js) → `POST /api/orders` y `POST /api/orders/{id}/upload-receipt`.
  - Admin: [`Orders.jsx`](file:///c:/GimApp/GymAppAdmin/src/pages/Orders.jsx) → `POST /api/admin/orders/{id}/approve` → [`OrderController.php`](file:///c:/GimApp/GymAppBackend/app/Http/Controllers/Api/OrderController.php) cambia `status` a `approved`, resta `quantity` en `Product::stock` y crea la notificación *"¡Compra lista para retirar!"*.
- **Registrar un pase diario de gimnasio (sin suscripción):**
  - Admin: [`Reports.jsx`](file:///c:/GimApp/GymAppAdmin/src/pages/Reports.jsx) → `POST /api/admin/reports/daily` → [`ReportController.php`](file:///c:/GimApp/GymAppBackend/app/Http/Controllers/Api/ReportController.php) inserta en `daily_incomes`, limpia la caché diaria y actualiza el total en `Dashboard.jsx` (`/api/admin/metrics`).
- **Cambiar las cuentas bancarias visibles para transferencias:**
  - Admin: [`Banks.jsx`](file:///c:/GimApp/GymAppAdmin/src/pages/Banks.jsx) → `POST /api/admin/settings` (`scope: 'public'`) → [`SettingController.php`](file:///c:/GimApp/GymAppBackend/app/Http/Controllers/Api/SettingController.php) guarda en `settings` y limpia `settings_public` para que la app móvil las lea en `GET /api/settings/public`.
