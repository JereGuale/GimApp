<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\BrevoMailService;
use App\Services\SupabaseStorage;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Crypt;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        $validated = $request->validate([
            'name'     => 'required|string|max:40',
            'username' => 'required|string|max:50|unique:users,username|alpha_dash',
            'email'    => 'required|email|unique:users,email',
            'password' => 'required|string|min:8|confirmed'
        ]);

        $request->validate([
            'verification_code' => 'required|string|size:6',
        ]);

        $pending = Cache::get($this->registrationCacheKey($validated['email']));
        if ($pending) {
            $pending = Crypt::decryptString($pending);
            $pending = json_decode($pending, true);
        }
        if (!$pending || !hash_equals($pending['code'], $request->input('verification_code'))) {
            return response()->json(['message' => 'El código de verificación no es válido o ha expirado.'], 422);
        }

        $user = User::create([
            'name'     => $validated['name'],
            'username' => $validated['username'],
            'email'    => $validated['email'],
            'password' => Hash::make($validated['password']),
            'role'     => 'user',
            'phone'    => $request->input('phone'),
        ]);

        $userRole = \Illuminate\Support\Facades\Cache::rememberForever('role_user', function () {
            return \App\Models\Role::where('name', 'user')->first();
        });
        if ($userRole)
            $user->assignRole($userRole);

        $token = $user->createToken('auth')->plainTextToken;
        $user->load('roles.permissions');
        $permissions = $user->roles->flatMap(fn($r) => $r->permissions)->unique('id')->values();
        Cache::forget($this->registrationCacheKey($validated['email']));

        return response()->json([
            'user' => $user, 'token' => $token,
            'roles' => $user->roles, 'permissions' => $permissions
        ], 201);
    }

    public function requestRegistrationCode(Request $request, BrevoMailService $brevo)
    {
        if (!$brevo->isConfigured() && config('mail.default') === 'log') {
            return response()->json([
                'message' => 'El servicio de correo no está configurado. Configura SMTP o Brevo antes de registrar usuarios.'
            ], 503);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:40',
            'username' => 'required|string|max:50|unique:users,username|alpha_dash',
            'email' => 'required|email|unique:users,email',
            'password' => 'required|string|min:8|confirmed',
            'phone' => 'nullable|string|max:40',
        ]);

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        Cache::put($this->registrationCacheKey($validated['email']), Crypt::encryptString(json_encode([
            'code' => $code,
            'data' => $validated,
        ])), now()->addMinutes(15));

        $bodyText = "Tu código para crear tu cuenta en GIGAFIT GYM es: {$code}\n\nEste código vence en 15 minutos. Si no solicitaste esta cuenta, ignora este correo.";
        $htmlContent = view('emails.verify-registration', [
            'code' => $code,
            'name' => $validated['name'],
        ])->render();

        try {
            if ($brevo->isConfigured()) {
                $brevo->send(
                    $validated['email'],
                    'Verifica tu correo - GIGAFIT GYM',
                    $bodyText,
                    $htmlContent,
                    $validated['name']
                );
            } else {
                Mail::html(
                    $htmlContent,
                    function ($message) use ($validated) {
                        $message->to($validated['email'])
                            ->subject('Verifica tu correo - GIGAFIT GYM');
                    }
                );
            }
        } catch (\Throwable $e) {
            Cache::forget($this->registrationCacheKey($validated['email']));
            Log::error('Registration verification email failed: ' . $e->getMessage());
            return response()->json(['message' => 'No se pudo enviar el código. Verifica la configuración del correo.'], 500);
        }

        return response()->json(['message' => 'Código enviado. Revisa tu correo electrónico.']);
    }

    private function registrationCacheKey(string $email): string
    {
        return 'registration_verification:' . strtolower(trim($email));
    }

    public function login(Request $request)
    {
        $validated = $request->validate([
            'email'    => 'required|string',
            'password' => 'required|string'
        ]);

        // Buscar por email o por el username (para login de cliente)
        $identifier = $validated['email'];
        $user = filter_var($identifier, FILTER_VALIDATE_EMAIL)
            ? User::where('email', $identifier)->first()
            : User::where('username', $identifier)->first();

        if (!$user || !Hash::check($validated['password'], $user->password)) {
            return response()->json(['message' => 'Invalid credentials'], 401);
        }

        if (!$user->is_active || ($user->suspended_until && $user->suspended_until->isFuture())) {
            $message = 'Cuenta suspendida o inactiva. Contacta al administrador.';
            if ($user->suspended_until && $user->suspended_until->isFuture()) {
                $formattedDate = $user->suspended_until->timezone('America/Bogota')->format('d/m/Y H:i');
                $message = "Tu cuenta ha sido suspendida temporalmente hasta el {$formattedDate}. Contacta al administrador.";
            }
            return response()->json(['message' => $message], 403);
        }

        $token = $user->createToken('auth')->plainTextToken;
        $user->load('roles.permissions');
        $permissions = $user->roles->flatMap(fn($r) => $r->permissions)->unique('id')->values();

        return response()->json([
            'user' => $user, 'token' => $token,
            'roles' => $user->roles, 'permissions' => $permissions
        ]);
    }

    public function googleCallback(Request $request)
    {
        $html = <<<'HTML'
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>GigaFit Gym - Autenticación</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0b0f14;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      text-align: center;
      padding: 24px;
    }
    .card {
      max-width: 360px;
      width: 100%;
      background: #131922;
      border: 1px solid #232d3b;
      border-radius: 16px;
      padding: 24px;
    }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #94a3b8; margin: 0 0 18px; }
    a.btn {
      display: inline-block;
      background: #f97316;
      color: #ffffff;
      text-decoration: none;
      font-weight: 600;
      padding: 12px 20px;
      border-radius: 10px;
      font-size: 14px;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Volviendo a GigaFit Gym...</h1>
    <p id="status">Completando el inicio de sesión con Google.</p>
    <a id="fallback" class="btn" href="gymapp://auth/google" style="display:none;">Abrir GigaFit Gym</a>
  </div>
  <script>
    (function () {
      var hash = window.location.hash ? window.location.hash.substring(1) : '';
      var search = window.location.search ? window.location.search.substring(1) : '';
      var hashParams = new URLSearchParams(hash);
      var searchParams = new URLSearchParams(search);
      var state = hashParams.get('state') || searchParams.get('state') || '';

      var targetBase = 'gymapp://auth/google';
      if (state.indexOf('mobile_redirect:') === 0) {
        var parts = state.split(':');
        var candidate = parts.slice(2).join(':');
        if (/^(gymapp|exp):\/\/[a-zA-Z0-9._\-\/:]*$/i.test(candidate)) {
          targetBase = candidate;
        }
      }

      var suffix = hash ? ('#' + hash) : (search ? ('?' + search) : '');
      var targetUrl = targetBase + suffix;

      var fallback = document.getElementById('fallback');
      fallback.href = targetUrl;
      fallback.style.display = 'inline-block';

      try {
        window.location.replace(targetUrl);
      } catch (e) {
        window.location.href = targetUrl;
      }
    })();
  </script>
</body>
</html>
HTML;

        return response($html, 200)->header('Content-Type', 'text/html; charset=utf-8');
    }

    public function googleAuth(Request $request)
    {
        $idToken = $request->input('id_token') ?: $request->input('token');
        $email = $request->input('email');
        $name = $request->input('name');
        $googleId = $request->input('google_id') ?: $request->input('sub');
        $picture = $request->input('photo') ?: $request->input('avatar') ?: $request->input('picture');

        // Si se envía id_token, verificarlo directamente con Google
        if ($idToken) {
            try {
                $response = \Illuminate\Support\Facades\Http::timeout(6)->get("https://oauth2.googleapis.com/tokeninfo", [
                    'id_token' => $idToken,
                ]);

                if ($response->successful()) {
                    $googleData = $response->json();
                    $email = $googleData['email'] ?? $email;
                    $name = $googleData['name'] ?? $name;
                    $googleId = $googleData['sub'] ?? $googleId;
                    $picture = $googleData['picture'] ?? $picture;
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('Google id_token verification fallback: ' . $e->getMessage());
            }
        }

        if (!$email) {
            return response()->json([
                'success' => false,
                'message' => 'No se pudo obtener el correo de la cuenta de Google.'
            ], 422);
        }

        // Buscar si ya existe el usuario por google_id o por email
        $user = null;
        if ($googleId) {
            $user = User::where('google_id', $googleId)->first();
        }
        if (!$user) {
            $user = User::where('email', $email)->first();
        }

        if ($user) {
            // Verificar si la cuenta está suspendida o inactiva
            if (!$user->is_active || ($user->suspended_until && $user->suspended_until->isFuture())) {
                $message = 'Cuenta suspendida o inactiva. Contacta al administrador.';
                if ($user->suspended_until && $user->suspended_until->isFuture()) {
                    $formattedDate = $user->suspended_until->timezone('America/Bogota')->format('d/m/Y H:i');
                    $message = "Tu cuenta ha sido suspendida temporalmente hasta el {$formattedDate}. Contacta al administrador.";
                }
                return response()->json(['message' => $message], 403);
            }

            // Actualizar google_id o foto si no los tenía
            $updates = [];
            if (!$user->google_id && $googleId) {
                $updates['google_id'] = $googleId;
            }
            if (!$user->profile_photo && $picture) {
                $updates['profile_photo'] = $picture;
            }
            if (!empty($updates)) {
                $user->update($updates);
            }
        } else {
            // Generar un username único basado en el email o nombre
            $baseUsername = \Illuminate\Support\Str::slug(explode('@', $email)[0], '_');
            if (empty($baseUsername)) {
                $baseUsername = 'user_' . rand(1000, 9999);
            }
            $usernameCandidate = $baseUsername;
            $counter = 1;
            while (User::where('username', $usernameCandidate)->exists()) {
                $usernameCandidate = $baseUsername . '_' . rand(100, 999);
                $counter++;
                if ($counter > 10) {
                    $usernameCandidate = 'user_' . time();
                    break;
                }
            }

            // Crear el nuevo usuario
            $user = User::create([
                'name'          => $name ?: explode('@', $email)[0],
                'username'      => $usernameCandidate,
                'email'         => $email,
                'google_id'     => $googleId,
                'role'          => 'user',
                'profile_photo' => $picture,
                'is_active'     => true,
            ]);

            $userRole = \App\Models\Role::where('name', 'user')->first();
            if ($userRole) {
                $user->assignRole($userRole);
            }
        }

        $token = $user->createToken('auth')->plainTextToken;
        $user->load('roles.permissions');
        $permissions = $user->roles->flatMap(fn($r) => $r->permissions)->unique('id')->values();

        return response()->json([
            'success'     => true,
            'user'        => $user,
            'token'       => $token,
            'roles'       => $user->roles,
            'permissions' => $permissions
        ], 200);
    }

    public function permissions(Request $request)
    {
        $user = $request->user();
        if (!$user)
            return response()->json(['success' => false, 'message' => 'No autenticado'], 401);
        $user->load('roles.permissions');
        $permissions = $user->roles->flatMap(fn($r) => $r->permissions)->unique('id')->values();
        return response()->json(['success' => true, 'data' => ['roles' => $user->roles, 'permissions' => $permissions]]);
    }

    public function profile(Request $request)
    {
        $user = $request->user();
        $user->load('roles.permissions');
        return response()->json(['success' => true, 'user' => $user, 'profile_photo_url' => $user->profile_photo_url]);
    }

    public function updateProfile(Request $request)
    {
        $user = $request->user();
        $validated = $request->validate([
            'name' => 'sometimes|nullable|string|max:255',
            'username' => 'sometimes|nullable|string|max:50|alpha_dash|unique:users,username,' . $user->id,
            'phone' => 'sometimes|nullable|string|max:20',
            'billing_name' => 'sometimes|nullable|string|max:255',
            'billing_email' => 'sometimes|nullable|email',
            'billing_phone' => 'sometimes|nullable|string|max:20',
            'billing_id_number' => 'sometimes|nullable|string|max:30',
            'billing_city' => 'sometimes|nullable|string|max:100',
            'billing_address' => 'sometimes|nullable|string',
        ], [
            'username.unique' => 'Este nombre de usuario ya está registrado por otra cuenta.',
            'username.alpha_dash' => 'El nombre de usuario no debe contener espacios ni caracteres especiales (solo letras, números, _ o -).',
            'username.max' => 'El nombre de usuario no puede superar los 50 caracteres.',
            'billing_email.email' => 'El correo de facturación debe ser un correo válido.',
        ]);

        if (isset($validated['name']) && $validated['name'] !== $user->name) {
            if ($user->name_changed_at && now()->diffInDays($user->name_changed_at) < 60) {
                $daysPassed = (int)now()->diffInDays($user->name_changed_at);
                $daysRemaining = max(1, 60 - $daysPassed);
                return response()->json([
                    'success' => false,
                    'error' => "No puedes cambiar tu nombre todavía. Debes esperar {$daysRemaining} día(s) más (el cambio se permite una vez cada 60 días)."
                ], 422);
            }
            $validated['name_changed_at'] = now();
        }

        if (isset($validated['username']) && $validated['username'] !== $user->username) {
            if ($user->username_changed_at && now()->diffInDays($user->username_changed_at) < 60) {
                $daysPassed = (int)now()->diffInDays($user->username_changed_at);
                $daysRemaining = max(1, 60 - $daysPassed);
                return response()->json([
                    'success' => false,
                    'error' => "No puedes cambiar tu nombre de usuario todavía. Debes esperar {$daysRemaining} día(s) más (el cambio se permite una vez cada 60 días)."
                ], 422);
            }
            $validated['username_changed_at'] = now();
        }

        $user->update($validated);

        // Reflejar cambios de nombre o teléfono en suscripciones activas/pendientes e invalidar caché del panel admin
        $subSync = [];
        if (array_key_exists('name', $validated) && !empty($validated['name'])) {
            $subSync['billing_name'] = $validated['name'];
        }
        if (array_key_exists('phone', $validated) && !empty($validated['phone'])) {
            $subSync['billing_phone'] = $validated['phone'];
        }
        if (!empty($subSync)) {
            \App\Models\Subscription::where('user_id', $user->id)
                ->whereIn('status', ['active', 'pending'])
                ->update($subSync);
        }
        Cache::forget('trainer_subscriptions_all');

        return response()->json(['success' => true, 'message' => 'Perfil actualizado exitosamente', 'user' => $user]);
    }

    public function changePassword(Request $request)
    {
        $validated = $request->validate([
            'current_password' => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ]);

        if (!Hash::check($validated['current_password'], $request->user()->password)) {
            return response()->json([
                'success' => false,
                'message' => 'La contraseña actual no es correcta.',
            ], 422);
        }

        if (Hash::check($validated['password'], $request->user()->password)) {
            return response()->json([
                'success' => false,
                'message' => 'La nueva contraseña debe ser diferente a la actual.',
            ], 422);
        }

        $request->user()->update([
            'password' => Hash::make($validated['password']),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Contraseña actualizada exitosamente.',
        ]);
    }

    public function deleteAccount(Request $request)
    {
        $user = $request->user();

        if (in_array($user->role, ['admin', 'super_admin'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Las cuentas de administrador no pueden eliminarse desde la app.',
            ], 403);
        }

        $confirmation = strtoupper(trim((string) $request->input('confirmation', '')));
        if ($confirmation !== 'ELIMINAR') {
            return response()->json([
                'success' => false,
                'message' => 'Escribe ELIMINAR para confirmar la eliminación permanente.',
            ], 422);
        }

        DB::transaction(function () use ($user) {
            \App\Models\Notification::where('user_id', $user->id)->delete();
            \App\Models\DeviceToken::where('user_id', $user->id)->delete();

            \App\Models\Subscription::where('user_id', $user->id)->update([
                'billing_name' => 'Cuenta eliminada',
                'billing_phone' => null,
                'billing_email' => null,
            ]);

            \App\Models\Order::where('user_id', $user->id)->update([
                'billing_name' => 'Cuenta eliminada',
                'billing_phone' => null,
                'billing_email' => null,
            ]);

            $deletedTag = 'deleted_' . $user->id . '_' . time();
            $user->tokens()->delete();
            $user->forceFill([
                'name' => 'Cuenta eliminada',
                'username' => $deletedTag,
                'email' => $deletedTag . '@deleted.local',
                'phone' => null,
                'profile_photo' => null,
                'password' => Hash::make(\Illuminate\Support\Str::random(40)),
                'is_active' => false,
            ])->save();
        });

        Cache::forget('trainer_subscriptions_all');

        return response()->json([
            'success' => true,
            'message' => 'Tu cuenta y datos personales fueron eliminados permanentemente.',
        ]);
    }

    public function uploadPhoto(Request $request)
    {
        $request->validate(['photo' => 'required|image|max:5120']);
        $user = $request->user();

        $ext = $request->file('photo')->getClientOriginalExtension();
        $fileName = 'profile_' . $user->id . '_' . time() . '.' . $ext;
        $filePath = 'profile_photos/' . $fileName;

        $supabase = new SupabaseStorage();
        if ($supabase->isConfigured()) {
            $photoUrl = $supabase->uploadFile($request->file('photo'), $filePath);
        }

        if (empty($photoUrl)) {
            // Fallback to local storage
            $request->file('photo')->storeAs('profile_photos', $fileName, 'public');
            $appUrl = rtrim(config('app.url', 'https://gimapp.onrender.com'), '/');
            $photoUrl = $appUrl . '/storage/' . $filePath;
        }

        $user->update(['profile_photo' => $photoUrl]);

        return response()->json([
            'success' => true,
            'message' => 'Foto de perfil actualizada',
            'profile_photo' => $photoUrl,
            'profile_photo_url' => $photoUrl
        ]);
    }
}