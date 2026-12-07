# 4. Base de Datos y Modelos (`GymAppBackend`)

Este documento explica qué base de datos utiliza **GimApp**, cómo se conecta el backend con **Supabase PostgreSQL**, qué tablas y modelos Eloquent existen, cómo se relacionan entre sí y cómo se hacen las operaciones CRUD en el código real.

---

## ¿Qué base de datos utiliza y cómo se conecta?

El backend usa **Eloquent ORM** (de Laravel), lo que le permite conectarse a distintos motores según el archivo `.env`:

- **En producción (Render + Supabase):** usa **PostgreSQL** (`DB_CONNECTION=pgsql`, puerto `5432`, `DB_SSLMODE=require`), tal como figura en `GymAppBackend/render.yaml` y en las consultas nativas de PostgreSQL (`EXTRACT(...)`, `TO_CHAR(...)`, `INTERVAL '7 days'`) dentro de `ReportController.php` y `SuperAdminMetricsController.php`.
- **En plantilla local (`.env.example`):** viene preconfigurado con `DB_CONNECTION=sqlite` para pruebas rápidas locales, aunque la configuración real de conexión está en `GymAppBackend/config/database.php` (`sqlite`, `mysql`, `mariadb`, `pgsql`, `sqlsrv`).

> **Nota de seguridad:** Las credenciales reales de producción (`DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `SUPABASE_SERVICE_KEY`) no se guardan en el repositorio por seguridad; viven en las variables de entorno del servicio en Render.

---

## Modelos Eloquent y Tablas de la Base de Datos

En Laravel, cada tabla principal tiene un **Modelo** en `GymAppBackend/app/Models/`. Además, existen tablas técnicas creadas por las migraciones en `GymAppBackend/database/migrations/`.

### 1. Tablas Principales del Negocio

| Tabla | Modelo Eloquent | Qué almacena y columnas clave |
| :--- | :--- | :--- |
| `users` | `User` | Usuarios del sistema (clientes, admins). Incluye `name`, `username`, `email`, `google_id`, `password` (hasheada), `role`, `profile_photo`, `phone`, `is_active`, `suspended_until`, campos `billing_*`, `name_changed_at`, `username_changed_at`. |
| `subscription_plans` | `SubscriptionPlan` | Planes de membresía: `name`, `description`, `price`, `duration` (`monthly`, `quarterly`, `semiannual`, `annual`/`yearly` o meses), `features` (JSON), `icon`, `color`, `is_best_value`, `status`. |
| `subscriptions` | `Subscription` | Suscripciones de usuarios: `user_id`, `subscription_plan_id`, `status` (`pending`, `active`, `expired`, `rejected`, `canceled`), `payment_method` (`transfer`, `manual`, `card`), `payment_receipt`, `card_data` (oculto/encriptado), `approved_by`, `approved_at`, `rejection_reason`, `starts_at`, `ends_at`, `price`, `notes`, campos `billing_*`. |
| `categories` | `Category` | Categorías de productos: `name`, `icon`, `color`, `status`. Incluye accessor `icon_url`. |
| `products` | `Product` | Productos de la tienda: `name`, `description`, `price`, `image`, `images` (JSON), `category_id`, `stock`, `is_featured`, `status`, `options` (JSON, ej. sabores/tallas). Incluye accessor `image_url`. |
| `orders` | `Order` | Pedidos de productos: `user_id`, `status` (`pending`, `approved`, `processing`, `shipped`, `completed`, `rejected`), `payment_method`, `payment_receipt`, `total`, `items` (JSON con los productos comprados), `approved_by`, `approved_at`, `rejection_reason`, `notes`, `shipping_method`, campos `billing_*`. |
| `daily_incomes` | `DailyIncome` | Ingresos por pases diarios: `client_name`, `amount`, `entry_date`. |
| `notifications` | `Notification` | Alertas internas para usuarios y admins: `user_id`, `type`, `title`, `message`, `data` (JSON), `read_at`. |
| `promotional_banners` | `PromotionalBanner` | Banners del carrusel principal: `title`, `description`, `price`, `image_url`, `button_text`, `button_action`, `is_active`, `display_order`. |
| `settings` | `Setting` | Configuraciones clave-valor agrupadas: `scope` (ej. `'public'`, `'global'`), `key`, `value` (JSON, por ejemplo cuentas bancarias o datos del gimnasio). |
| `offers` | `Offer` | Ofertas destacadas con vigencia: `title`, `subtitle`, `price`, `image_url`, `is_image_only`, `starts_at`, `ends_at`, `status`. |
| `promotions` | `Promotion` | Descuentos porcentuales aplicados a producto o categoría: `name`, `description`, `discount_percent`, `starts_at`, `ends_at`, `status`, `product_id`, `category_id`. |
| `locations` | `Location` | Sedes del gimnasio: `name`, `address`, `city`, `status`. |
| `checkins` | `Checkin` | Registros de entrada: `user_id`, `location_id`, `checked_in_at`. *(Consultada en métricas de horas pico).* |

### 2. Tablas de Seguridad, Tokens y Soporte (Laravel / Sanctum / Spatie)

| Tablas | Origen / Migración | Para qué sirven |
| :--- | :--- | :--- |
| `personal_access_tokens` | Laravel Sanctum | Guarda los tokens Bearer activos cuando un usuario inicia sesión. |
| `roles`, `permissions`, `model_has_roles`, `model_has_permissions`, `role_has_permissions` | Spatie Laravel Permission (`Role`, `Permission`) | Sistema RBAC de roles (`user`, `admin`, `super_admin`) y permisos. |
| `password_reset_codes` | `create_password_reset_codes_table` | Códigos de 6 dígitos (con `expires_at`) para recuperar contraseña. |
| `password_reset_tokens`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs` | Laravel base (`0001_01_01_*`) | Sesiones, caché en base de datos y colas de trabajos. |

---

## Relaciones Entre Modelos

```
User (1) ──────< (N) Subscription (N) >────── (1) SubscriptionPlan
  │                    │
  │                    └── approved_by ──▶ User (admin que aprobó)
  │
  ├──────< (N) Order (approved_by ──▶ User)
  ├──────< (N) Notification
  └──────< (N) Checkin (N) >────── (1) Location

Category (1) ──────< (N) Product
    │                     │
    └──< Promotion >──────┘
```

- **`User`** tiene muchas `subscriptions` (`hasMany`) y muchas `notifications` (`hasMany`), además del trait `HasApiTokens` (Sanctum) y `HasRoles` (Spatie).
- **`Subscription`** pertenece a `User` (`user()`), a `SubscriptionPlan` (`plan()`) y al administrador que la aprobó (`approvedBy()`).
- **`Order`** pertenece a `User` (`user()`) y al administrador que la aprobó (`approvedBy()`). Los productos de cada pedido se guardan en la columna JSON `items`.
- **`Product`** pertenece a `Category` (`belongsTo`). Al guardar o eliminar un `Product` o `Category`, su evento `booted()` ejecuta `Cache::flush()`.
- **`Promotion`** pertenece a `Product` y/o `Category` (`belongsTo`).
- **`Checkin`** pertenece a `User` y a `Location` (`belongsTo`).

---

## Cómo se Realizan las Operaciones CRUD (Ejemplos Reales)

**CRUD** significa *Create (Crear), Read (Leer), Update (Actualizar), Delete (Eliminar)*. En GimApp, los controladores no escriben SQL manual para tareas normales, sino que usan métodos de **Eloquent**:

### 1. Crear (Create)
Ejemplo en `CategoryController@store`:
```php
$category = Category::create($validated);
```
O en `OrderController@store`, donde valida stock, calcula el total en el servidor y crea el registro:
```php
$order = Order::create([
    'user_id' => $user->id,
    'status' => 'pending',
    'payment_method' => $request->payment_method,
    'total' => $total,
    'items' => $orderItems,
    // ...
]);
```

### 2. Leer (Read)
Ejemplo en `SubscriptionController@my` (trae la última suscripción del usuario junto con sus relaciones):
```php
$subscription = Subscription::with(['plan', 'approvedBy', 'user'])
    ->where('user_id', $request->user()->id)
    ->orderByDesc('created_at')
    ->first();
```

### 3. Actualizar (Update)
Ejemplo en `OrderController@approve` (cambia el estado de la orden y descuenta el stock de cada producto):
```php
$order->approve($request->user()->id);

foreach ($order->items as $item) {
    $product = Product::find($item['product_id']);
    if ($product && $product->stock !== null) {
        $newStock = max(0, $product->stock - $item['quantity']);
        $product->update(['stock' => $newStock]);
    }
}
```

### 4. Eliminar (Delete)
Ejemplo en `ReportController@deleteDaily`:
```php
$income = DailyIncome::find($id);
$income->delete();
```
