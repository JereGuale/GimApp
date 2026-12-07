# 5. Instalación, Ejecución y Conceptos Importantes

Esta guía explica paso a paso cómo preparar tu computadora, cómo ejecutar el proyecto (conectado a la nube o 100% en local) y qué significa cada término técnico usado en el código.

---

## Parte A: Instalación y Ejecución

### Escenario 1 (Recomendado): Ejecutar Frontend y Panel Admin en local conectados al Backend en la Nube (Render + Supabase)

Como el backend Laravel ya está desplegado en `https://gimapp.onrender.com/api` y conectado a Supabase, **no necesitas correr PHP ni Laravel en tu PC** para usar o probar el Panel Web y la App Móvil.

#### 1. ¿Qué necesitas instalar?
- **Node.js (LTS)** y **npm** (para el Panel Web y la App Móvil).
- **Git** (para control de versiones).
- *(En celular, la app **Expo Go** si quieres probar la app móvil en tu teléfono en la misma red Wi-Fi).*

#### 2. Instalar dependencias (solo la primera vez tras clonar)
En **Panel Admin**:
```powershell
cd GymAppAdmin
npm install
```

En **App Móvil**:
```powershell
cd GymAppFrontend
npm install
```

#### 3. Configurar las variables de entorno para apuntar a Render
- **Panel Admin (`GymAppAdmin`):** crea el archivo `GymAppAdmin/.env.local` (ignorado por Git) con:
  ```env
  VITE_API_BASE_URL=https://gimapp.onrender.com/api
  ```
- **App Móvil (`GymAppFrontend`):**
  1. Genera `.env.js` con tu IP local ejecutando:
     ```powershell
     node set_backend_ip.js
     ```
  2. Para que en modo desarrollo (`npm start`) se conecte a **Render** en lugar de buscar un servidor local en el puerto `8000`, define la variable `EXPO_PUBLIC_API_URL` en la terminal (o agrégala a `GymAppFrontend/.env`):
     ```powershell
     $env:EXPO_PUBLIC_API_URL="https://gimapp.onrender.com/api"
     ```

#### 4. Iniciar ambos proyectos
- **Terminal 1 — Panel Web (`GymAppAdmin`):**
  ```powershell
  cd GymAppAdmin
  npm run dev
  ```
  Disponible en: `http://localhost:5173/`

- **Terminal 2 — App Móvil (`GymAppFrontend`):**
  ```powershell
  cd GymAppFrontend
  $env:EXPO_PUBLIC_API_URL="https://gimapp.onrender.com/api"
  npm start
  ```
  Disponible en: `http://localhost:8081` (escanea el QR con Expo Go o presiona `w` para abrir en navegador web).

> **Nota en Windows (PowerShell):** Si al ejecutar `npm` aparece el error *"la ejecución de scripts está deshabilitada en este sistema"*, ejecuta una sola vez:
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser RemoteSigned -Force
> ```
> O usa `npm.cmd` en lugar de `npm`.

---

### Escenario 2: Ejecutar también el Backend (`GymAppBackend`) en local

Si necesitas modificar código PHP/Laravel y probarlo antes de subirlo a Render:

1. **Instalar:** **PHP (`^8.2`)** y **Composer** (o un entorno como Laragon / Laravel Herd).
2. **Instalar dependencias y configurar `.env`:**
   ```powershell
   cd GymAppBackend
   composer install
   copy .env.example .env
   php artisan key:generate
   ```
3. **Configurar base de datos en `GymAppBackend/.env`:**
   - Para pruebas locales rápidas puedes dejar `DB_CONNECTION=sqlite` (y crear `database/database.sqlite`), o configurar PostgreSQL/MySQL.
   - Si quieres probar subida de fotos a Supabase Storage, agrega `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` y `SUPABASE_STORAGE_BUCKET=gym-images`.
4. **Ejecutar migraciones y seeders:**
   ```powershell
   php artisan migrate
   php artisan db:seed
   ```
   *(Consulta también `GymAppBackend/CREATE_USERS_INSTRUCTIONS.md` para credenciales de prueba de admin/trainer).*
5. **Levantar el servidor accesible en tu red local (para que el celular pueda verlo):**
   ```powershell
   php artisan serve --host=0.0.0.0 --port=8000
   ```
6. En ese caso, en `GymAppAdmin` elimina `.env.local` (para que use `http://127.0.0.1:8000/api`) y en `GymAppFrontend` ejecuta `node set_backend_ip.js` y luego `npm start` **sin** `EXPO_PUBLIC_API_URL` (para que apunte a `http://<TU_IP_WIFI>:8000/api`).

---

### Cómo comprobar que todo funciona correctamente

1. **Backend en la nube:** abre `https://gimapp.onrender.com/api/ping` en tu navegador (si estaba en reposo en Render gratuito puede tardar ~30–45 segundos en responder). Debe devolver:
   ```json
   {"status":"ok","database":"connected","expired_updated":0,"timestamp":"..."}
   ```
2. **Panel Admin:** abre `http://localhost:5173/` y verifica que carga la pantalla de inicio de sesión (*GigaFit Gim — Panel de Administración*).
3. **App Móvil:** en la terminal de Expo debe aparecer `Waiting on http://localhost:8081` y al abrir en Expo Go o web (`w`) debe cargar el carrusel de banners y productos desde `/api/banners/active` y `/api/categories`.

---

## Parte B: Glosario de Conceptos Importantes

Si estás aprendiendo desarrollo de software, estos son los conceptos clave que usa tu proyecto:

| Concepto | Explicación sencilla | Dónde lo ves en GimApp |
| :--- | :--- | :--- |
| **Frontend vs Backend** | El **Frontend** es lo que ve y toca el usuario (pantallas, botones). El **Backend** es el programa oculto en un servidor que valida reglas, protege datos y habla con la base de datos. | Frontend: `GymAppAdmin`, `GymAppFrontend`. Backend: `GymAppBackend`. |
| **API REST** | Es el "idioma" por internet (usando URLs y JSON) mediante el cual el frontend le pide cosas al backend (`GET` para leer, `POST` para crear, `PUT` para actualizar, `DELETE` para borrar). | Definida en `GymAppBackend/routes/api.php`. |
| **JSON** | Formato de texto ligero con llaves `{ "clave": "valor" }` para enviar datos estructurados entre el frontend y el backend. | Todas las respuestas `response()->json(...)` de Laravel. |
| **Ruta (Route)** | Una dirección URL conectada a una función del backend. | Ej.: `POST /api/login` → `AuthController@login`. |
| **Controlador (Controller)** | Archivo donde vive la lógica que procesa una petición: valida lo que llegó, llama a los modelos y devuelve una respuesta. | `GymAppBackend/app/Http/Controllers/Api/*.php`. |
| **Modelo (Model) y ORM Eloquent** | Un Modelo representa una tabla de la base de datos como un objeto en código PHP. El ORM (Eloquent) traduce código PHP a consultas SQL automáticamente. | `User`, `Order`, `Subscription` en `app/Models/`. |
| **Migración (Migration)** | Archivo que describe cómo crear o modificar una tabla en la base de datos mediante código, para poder replicarla en cualquier servidor. | `GymAppBackend/database/migrations/*.php`. |
| **Middleware** | Un "guardia" o filtro por el que pasa toda petición antes de llegar al controlador. | `CorsMiddleware`, `auth:sanctum`, `SuperAdminMiddleware`. |
| **Token Bearer (Sanctum)** | Es como una "pulsera VIP" digital que el backend entrega al iniciar sesión. El frontend la envía en cada petición (`Authorization: Bearer <token>`) para demostrar quién eres sin pedir la contraseña otra vez. | Generado con `$user->createToken('auth')` en `AuthController`. |
| **RBAC (Roles y Permisos)** | Control de acceso según el rol del usuario (`user`, `admin`, `super_admin`). | Paquete `spatie/laravel-permission` + `AdminPanelRolesController`. |
| **CORS** | Regla de seguridad de los navegadores que bloquea peticiones entre dominios diferentes (ej. `localhost:5173` llamando a `gimapp.onrender.com`) si el servidor no da permiso explícito. | `CorsMiddleware.php`. |
| **Variables de entorno (`.env`)** | Archivos donde se guardan URLs, claves secretas y contraseñas fuera del código fuente. Por seguridad nunca se suben al repositorio público. | `.env`, `.env.local`, `.env.example`, `.env.production`. |
| **FormData** | Formato especial de petición HTTP usado cuando necesitas enviar archivos (imágenes) además de texto. | Subida de comprobantes (`uploadReceipt`) y fotos de perfil (`uploadPhoto`). |
| **Caché (Cache)** | Memoria temporal rápida para no repetir consultas pesadas a la base de datos en cada clic. | `Cache::remember(...)` en Laravel y `PersistentCache` / `memoryCache` en frontends. |
