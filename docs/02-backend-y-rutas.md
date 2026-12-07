# 2. Backend (`GymAppBackend`) y Funcionamiento Completo de las Rutas

Este documento explica cómo funciona el backend en **Laravel 12** y detalla **todas las rutas reales** definidas en `GymAppBackend/routes/api.php` y `GymAppBackend/routes/web.php`.

---

## ¿Qué son las rutas en este proyecto?

Una **ruta** es la dirección URL (junto con el método HTTP) que conecta una acción del frontend con una función específica dentro de un **Controlador** del backend.

En Laravel, todas las rutas definidas en `GymAppBackend/routes/api.php` llevan automáticamente el prefijo **`/api`** (configurado en `GymAppBackend/bootstrap/app.php`).  
Por ejemplo, una ruta escrita como `Route::post('/login', ...)` en realidad responde en:
- Local: `http://127.0.0.1:8000/api/login`
- Nube (Render): `https://gimapp.onrender.com/api/login`

### ¿Cómo se protegen las rutas? (Middlewares)

Antes de ejecutar un controlador, una petición pasa por filtros llamados **middlewares**:

1. **`CorsMiddleware`** (`app/Http/Middleware/CorsMiddleware.php`): se ejecuta en **todas** las peticiones (`$middleware->prepend(...)` en `bootstrap/app.php`). Responde a peticiones `OPTIONS` y agrega cabeceras `Access-Control-Allow-*` para permitir que el Panel Admin y Expo Web se comuniquen con Render desde otro dominio o puerto.
2. **`auth:sanctum`**: exige que la petición envíe la cabecera `Authorization: Bearer <TOKEN>`. Si no hay token o es inválido, `bootstrap/app.php` devuelve `401 Unauthenticated` en formato JSON.
3. **`super_admin`** (`SuperAdminMiddleware`): además de estar autenticado, exige que el usuario tenga rol Spatie `super_admin` o que su columna `role` sea `'admin'` o `'super_admin'`. Si no cumple, responde `403 Forbidden`.
4. **`admin`** (`AdminMiddleware`): existe en `app/Http/Middleware/AdminMiddleware.php` (en `production` exige `$user->isAdmin()`), aunque actualmente en `routes/api.php` el alias `admin` no está asignado a ningún grupo de rutas.

---

## Rutas Web (`GymAppBackend/routes/web.php`)

| Método | URL | Qué ejecuta | Qué devuelve |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Función anónima | Vista `welcome` de Laravel (`resources/views/welcome.blade.php`). |

*(Además, Laravel registra `/up` en `bootstrap/app.php` como endpoint interno de salud).*

---

## Rutas API Públicas (`GymAppBackend/routes/api.php`, sin token)

Estas rutas pueden llamarse sin haber iniciado sesión:

| Método | Endpoint (`/api/...`) | Controlador y método | Qué recibe | Qué devuelve |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/login` | `AuthController@login` | `{ email, password }` (`email` acepta correo o `username`) | `200`: `{ user, token, roles, permissions }` / `401` credenciales / `403` cuenta suspendida |
| `POST` | `/api/register/request-code` | `AuthController@requestRegistrationCode` | `{ name, username, email, password, password_confirmation, phone? }` | Envía código de 6 dígitos al correo (vence en 15 min) y responde `{ message }`. `503` si `mail.default === 'log'`. |
| `POST` | `/api/register` | `AuthController@register` | `{ name, username, email, password, password_confirmation, verification_code, phone? }` | `201`: `{ user, token, roles, permissions }` / `422` si código inválido/expirado |
| `POST` | `/api/auth/google` | `AuthController@googleAuth` | `{ id_token?, access_token?, google_id?, email?, name?, photo? }` | Verifica `id_token` con `oauth2.googleapis.com/tokeninfo`, crea/busca usuario y devuelve `{ success, user, token, roles, permissions }`. |
| `POST` | `/api/password/request-reset` | `PasswordResetController@requestReset` | `{ email }` | Inserta código de 6 dígitos en `password_reset_codes` y envía correo. |
| `POST` | `/api/password/verify-code` | `PasswordResetController@verifyCode` | `{ email, code }` | `200`: `{ message, valid: true }` / `400`: `{ message, valid: false }` |
| `POST` | `/api/password/reset` | `PasswordResetController@reset` | `{ email, code, password, password_confirmation }` | Actualiza contraseña hasheada, borra código y responde `{ message }`. |
| `GET` | `/api/categories` | `CatalogController@categories` | — | Lista de categorías con relación `products` (cacheado 300s en `catalog_categories_with_products`). |
| `GET` | `/api/categories/{id}/products` | `CatalogController@categoryProducts` | Parámetro URL `id` | Lista de productos de esa categoría (`404` si no existe). |
| `GET` | `/api/subscription/plans` | `CatalogController@subscriptionPlans` | — | Planes con `status = 'active'` (cacheado 300s). |
| `GET` | `/api/banners/active` | `BannerController@getActiveBanners` | — | `{ success: true, data: [...] }` con banners donde `is_active = true` ordenados por `display_order` (cacheado 300s). |
| `GET` | `/api/offers/active` | `OfferController@active` | — | Oferta activa vigente según `starts_at` y `ends_at` (o `null`). |
| `GET` | `/api/ping` | Closure en `routes/api.php` | — | Ejecuta `SELECT 1` y `Subscription::updateExpiredStatus()`. Devuelve `{ status, database, expired_updated, timestamp }`. |
| `GET` | `/api/settings/public` | `SettingController@indexPublic` | — | Ajustes con `scope = 'public'` (cuentas bancarias, teléfono WhatsApp, datos del gimnasio; cacheado 300s). |

---

## Rutas API Protegidas (`middleware('auth:sanctum')`)

Todas las rutas siguientes requieren la cabecera `Authorization: Bearer <token>`.

### 1. Inicio del cliente, perfil y notificaciones

| Método | Endpoint (`/api/...`) | Controlador y método | Qué recibe | Qué devuelve |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/home` | `HomeController@index` | Token Bearer | Actualiza expiraciones y devuelve `{ user, subscription }` (suscripción activa con `plan`). |
| `GET` | `/api/profile` | `AuthController@profile` | Token Bearer | `{ success: true, user, profile_photo_url }` con roles y permisos. |
| `PUT` | `/api/profile` | `AuthController@updateProfile` | Campos opcionales: `name`, `username`, `phone`, `billing_*` | `{ success: true, message, user }`. Impide cambiar `name` o `username` más de 1 vez cada 60 días (`422`). |
| `PUT` | `/api/profile/password` | `AuthController@changePassword` | `{ current_password, password, password_confirmation }` | `{ success: true, message }` / `422` si contraseña actual incorrecta o igual a la nueva. |
| `POST` | `/api/profile/photo` | `AuthController@uploadPhoto` | `FormData` con imagen `photo` (`max:5120` KB) | Sube a Supabase Storage (`profile_photos/...`) o `public/storage` y devuelve `{ success, message, profile_photo, profile_photo_url }`. |
| `GET` | `/api/notifications` | `NotificationController@index` | Token Bearer | Borra leídas con >3 días y devuelve hasta 50 notificaciones del usuario autenticado. |
| `GET` | `/api/notifications/unread-count` | `NotificationController@unreadCount` | Token Bearer | `{ count: <número> }` de notificaciones con `read_at = null`. |
| `POST` | `/api/notifications/{id}/read` | `NotificationController@markAsRead` | `id` en URL | `{ message, notification }` con `read_at` actualizado. |
| `POST` | `/api/notifications/read-all` | `NotificationController@markAllAsRead` | Token Bearer | `{ message }` tras marcar todas como leídas. |
| `DELETE` | `/api/notifications/{id}` | `NotificationController@destroy` | `id` en URL | `{ message }` tras eliminar la notificación del usuario. |

### 2. Suscripciones y pedidos del cliente

| Método | Endpoint (`/api/...`) | Controlador y método | Qué recibe | Qué devuelve |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/subscription/my` | `SubscriptionController@my` | Token Bearer | Última suscripción del usuario (con `plan`, `approvedBy`, `user`). Si faltan 5, 3 o 1 días para vencer, crea notificación `subscription_expiring`. |
| `GET` | `/api/subscription/history` | `SubscriptionController@history` | Token Bearer | Lista completa de suscripciones del usuario ordenadas de más reciente a más antigua. |
| `POST` | `/api/subscription/subscribe` | `SubscriptionController@store` | `{ subscription_plan_id, payment_method: "transfer", billing_*? }` | `201`: `{ message, subscription }` en estado `pending`. Si ya tiene una `active` o `pending`, devuelve `409`. |
| `POST` | `/api/subscription/{id}/upload-receipt` | `SubscriptionController@uploadReceipt` | `FormData` con imagen `receipt` (`max:5120` KB) | Sube comprobante a Supabase (`receipts/...`), mantiene `status = 'pending'`, limpia caché admin y notifica a los admins (`Notification::notifyAdmins`). |
| `POST` | `/api/orders` | `OrderController@store` | `{ items: [{ product_id, quantity, selected_option? }], payment_method: "transfer"|"card", notes?, shipping_method?: "local", billing_*? }` | Valida stock, calcula total en servidor, crea pedido `pending` y devuelve `201`: `{ message, order }`. |
| `POST` | `/api/orders/{id}/upload-receipt` | `OrderController@uploadReceipt` | `FormData` con imagen `receipt` (`max:5120` KB) | Sube comprobante a Supabase (`order_receipts/...`), notifica a admins (`notifyAdminsAboutOrder`) y devuelve `{ message, order }`. |
| `GET` | `/api/orders/my` | `OrderController@myOrders` | Token Bearer | Lista de pedidos del usuario ordenados por `created_at DESC`. |

### 3. Rutas administrativas y de entrenador (`auth:sanctum`)

> **Observación del código:** Estas rutas están agrupadas bajo `auth:sanctum` en `routes/api.php`; el acceso en la interfaz web se filtra al iniciar sesión en `GymAppAdmin/src/pages/Login.jsx` (solo roles `admin` o `super_admin`).

#### Suscripciones (`/trainer/subscriptions/*` — `TrainerSubscriptionController`)
| Método | Endpoint (`/api/...`) | Qué hace |
| :--- | :--- | :--- |
| `GET` | `/api/trainer/subscriptions` | Lista suscripciones. Filtros opcionales: `status` (`all`, `expiring`, `pending`, `active`, etc.), `days`, `plan_id`, `search`, `user_id`, `limit`. Cachea 30s la consulta por defecto. |
| `GET` | `/api/trainer/subscriptions/pending-count` | Devuelve `{ count }` de suscripciones con `status = 'pending'`. |
| `POST` | `/api/trainer/subscriptions/{id}/approve` | Aprueba suscripción pendiente, calcula `starts_at` y `ends_at` (`duración * 30 días`), notifica al cliente y limpia cachés. |
| `POST` | `/api/trainer/subscriptions/{id}/reject` | Recibe `{ reason? }`, cambia estado a `rejected` y notifica al cliente. |
| `POST` | `/api/trainer/subscriptions/{id}/renew` | Extiende desde `ends_at` si sigue vigente o desde `now()` si expiró. |
| `POST` | `/api/trainer/subscriptions/create` | Crea suscripción manual (`payment_method = 'manual'`, estado `active`) para un `user_id` y `subscription_plan_id`. |
| `POST` | `/api/trainer/subscriptions/{id}/phone` | Actualiza `billing_phone` en la suscripción y `phone` en el usuario. |
| `POST` | `/api/trainer/subscriptions/{id}/notes` | Actualiza notas administrativas (`notes` / fallback `billing_address`). |
| `POST` | `/api/trainer/subscriptions/{id}/client-details` | Actualiza nombre, teléfono, correo, fechas (`starts_at`, `ends_at`), plan y notas en suscripción y usuario. |
| `DELETE` | `/api/trainer/subscriptions/{id}` | Notifica al usuario y elimina la suscripción. |

#### Pedidos (`/admin/orders/*` — `OrderController`)
| Método | Endpoint (`/api/...`) | Qué hace |
| :--- | :--- | :--- |
| `GET` | `/api/admin/orders` | Lista pedidos con filtros `status`, `search`, `user_id`, `limit`. |
| `GET` | `/api/admin/orders/pending-count` | Devuelve `{ count }` de pedidos pendientes. |
| `POST` | `/api/admin/orders/{id}/approve` | Aprueba pedido pendiente, **descuenta `stock`** de cada producto y notifica al cliente (*¡Compra lista para retirar!*). |
| `POST` | `/api/admin/orders/{id}/reject` | Rechaza pedido pendiente (`{ reason? }`) y notifica al cliente. |
| `POST` | `/api/admin/orders/{id}/status` | Cambia estado a `pending`, `approved`, `processing`, `shipped`, `completed` o `rejected` y notifica al cliente. |
| `DELETE` | `/api/admin/orders/{id}` | Elimina el pedido (y el archivo local si existiera). |

#### Catálogo y Banners (Recursos CRUD y `BannerController`)
| Recurso / Endpoint | Controlador | Endpoints generados / definidos |
| :--- | :--- | :--- |
| `/api/admin/categories` | `CategoryController` | `GET`, `POST`, `GET /{id}`, `PUT/PATCH /{id}`, `DELETE /{id}` |
| `/api/admin/products` | `ProductController` | `GET` (filtros `category_id`, `is_featured`, `search`), `POST`, `GET /{id}`, `PUT/PATCH /{id}`, `DELETE /{id}`. Soporta archivos `images[]`, Base64 o URLs HTTP y sube a Supabase Storage. |
| `/api/admin/subscription-plans` | `SubscriptionPlanController` | `GET`, `POST`, `GET /{id}`, `PUT/PATCH /{id}`, `DELETE /{id}` |
| `/api/admin/promotions` | `PromotionController` | `GET`, `POST`, `GET /{id}`, `PUT/PATCH /{id}`, `DELETE /{id}` |
| `/api/admin/banners` | `BannerController` | `GET /admin/banners`, `POST /admin/banners`, `PUT /admin/banners/{id}`, `POST /admin/banners/{id}/image`, `DELETE /admin/banners/{id}/image`, `DELETE /admin/banners/{id}` |

#### Reportes, Métricas, Usuarios y Roles
| Método | Endpoint (`/api/...`) | Controlador y método | Qué hace |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/metrics` | `SuperAdminMetricsController@index` | Métricas globales (ingresos mensuales/semanales/diarios, gráfico semanal, usuarios, horas pico, pendientes y últimas 5 suscripciones). Cacheado 120s. |
| `GET` | `/api/admin/reports/dashboard` | `ReportController@dashboard` | Resumen de métricas para reportes (cacheado 60s). |
| `GET` | `/api/admin/reports/daily` | `ReportController@daily` | Recibe `?date=YYYY-MM-DD`, devuelve `{ data, total }` de `daily_incomes`. |
| `POST` | `/api/admin/reports/daily` | `ReportController@storeDaily` | Registra un pase diario `{ client_name, amount, entry_date? }`. |
| `DELETE` | `/api/admin/reports/daily/{id}` | `ReportController@deleteDaily` | Elimina un registro de `daily_incomes` y limpia caché. |
| `GET` | `/api/admin/reports/monthly` | `ReportController@monthly` | Recibe `?month=&year=`, devuelve `{ data, total }` de suscripciones de ese mes. |
| `GET` | `/api/admin/users` y `/api/admin/users/list` | `SuperAdminUserController@index` | Lista usuarios activos. Con `all=true`, `paginate=false` o `search` incluye `has_active_subscription`, plan y fecha fin; si no, pagina de 20 en 20. |
| `PUT` | `/api/admin/users/{id}/manage` | `SuperAdminUserController@update` | Actualiza `name`, `email`, `role` (`user`/`admin`), `is_active`, `suspended_until`. |
| `GET` | `/api/admin/roles` | `AdminPanelRolesController@listRoles` | Lista roles activos de Spatie (`Role::where('is_active', true)`). |
| `POST` | `/api/admin/users/{user}/role` | `AdminPanelRolesController@changeUserRole` | Cambia el rol de otro usuario (verifica internamente `$authUser->hasRole('super_admin')`). |
| `GET` | `/api/admin/roles/permissions` | `AdminPanelRolesController@rolesPermissionsMatrix` | Devuelve roles activos con sus permisos asociados. |

### 4. Rutas con doble protección (`auth:sanctum` + `super_admin`)

| Método | Endpoint (`/api/...`) | Controlador y método | Qué hace |
| :--- | :--- | :--- | :--- |
| `PUT` | `/api/admin/users/{id}` | `SuperAdminUserController@update` | Actualiza datos, rol o suspensión del usuario. |
| `POST` | `/api/admin/users/{id}/cancel-subscription` | `SuperAdminUserController@cancelSubscription` | Cancela la suscripción activa del usuario (`status = 'canceled'`, `ends_at = now()`). |
| `apiResource` | `/api/admin/locations` | `LocationController` | CRUD completo de sedes/ubicaciones (`GET`, `POST`, `GET /{id}`, `PUT/PATCH /{id}`, `DELETE /{id}`). |
| `apiResource` | `/api/admin/offers` | `OfferController` | CRUD completo de ofertas (`GET`, `POST`, `GET /{id}`, `PUT/PATCH /{id}`, `DELETE /{id}`). |
| `GET` | `/api/admin/settings` | `SettingController@index` | Lista configuraciones (filtrable con `?scope=public`). |
| `POST` | `/api/admin/settings` | `SettingController@upsert` | Crea o actualiza un ajuste (`{ scope?, key, value }`) y limpia caché `settings_public`. |

---

## Nota importante sobre un controlador sin ruta activa

En `GymAppBackend/app/Http/Controllers/Api/CheckinController.php` existe el método `store()` para registrar check-ins en la tabla `checkins`, y `SuperAdminMetricsController` consulta la tabla `checkins` para `peak_hours`. Sin embargo, **actualmente no hay ninguna ruta en `routes/api.php` conectada a `CheckinController`**.
