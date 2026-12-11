<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Subscription;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class AdminSubscriptionController extends Controller
{
    /**
     * Get all subscriptions (filterable)
     */
    public function index(Request $request)
    {
        // Actualizar automáticamente suscripciones que hayan rebasado su fecha de fin
        Subscription::updateExpiredStatus();

        $query = Subscription::with(['user', 'plan', 'approvedBy']);

        // Filtrar por estado
        if ($request->status === 'expiring') {
            $days = (int)$request->input('days', 7);
            $query->expiringSoon($days);
        } elseif ($request->has('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        // Filtrar por plan
        if ($request->has('plan_id')) {
            $query->where('subscription_plan_id', $request->plan_id);
        }

        // Búsqueda por usuario
        if ($request->has('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($subscriptionQuery) use ($search) {
                $subscriptionQuery->where('billing_id_number', 'like', '%' . $search . '%')
                    ->orWhereHas('user', function ($q) use ($search) {
                        $q->where('name', 'like', '%' . $search . '%')
                            ->orWhere('email', 'like', '%' . $search . '%')
                            ->orWhere('phone', 'like', '%' . $search . '%')
                            ->orWhere('billing_id_number', 'like', '%' . $search . '%');
                    });
            });
        }

        // Filtrar por usuario
        if ($request->has('user_id') && $request->user_id) {
            $query->where('user_id', $request->user_id);
        }

        // Límite opcional de registros para cargas rápidas
        if ($request->has('limit')) {
            $query->limit((int)$request->limit);
        }

        $isDefaultQuery = !$request->has('user_id') && !$request->has('search') && (!$request->has('status') || $request->status === 'all') && !$request->has('plan_id') && !$request->has('limit');

        if ($isDefaultQuery) {
            $subscriptions = \Illuminate\Support\Facades\Cache::remember('trainer_subscriptions_all', 30, function () use ($query) {
                $subs = $query->orderByDesc('created_at')->get();
                foreach ($subs as $sub) {
                    if (empty($sub->billing_phone)) {
                        $sub->billing_phone = $sub->resolved_phone;
                    }
                    if ($sub->user && empty($sub->user->phone) && !empty($sub->resolved_phone)) {
                        $sub->user->phone = $sub->resolved_phone;
                    }
                }
                return $subs;
            });
            return response()->json($subscriptions);
        }

        $subscriptions = $query->orderByDesc('created_at')->get();

        foreach ($subscriptions as $sub) {
            if (empty($sub->billing_phone)) {
                $sub->billing_phone = $sub->resolved_phone;
            }
            if ($sub->user && empty($sub->user->phone) && !empty($sub->resolved_phone)) {
                $sub->user->phone = $sub->resolved_phone;
            }
        }

        return response()->json($subscriptions);
    }

    protected function invalidateSubscriptionCaches(?Subscription $subscription = null): void
    {
        \Illuminate\Support\Facades\Cache::forget('trainer_subscriptions_all');
        \Illuminate\Support\Facades\Cache::forget('admin_dashboard_metrics_v2');
        \Illuminate\Support\Facades\Cache::forget('subs_expired_checked');
        \Illuminate\Support\Facades\Cache::forget('report_monthly_' . now()->year . '_' . now()->month);
        if ($subscription && $subscription->starts_at) {
            $startsAt = \Carbon\Carbon::parse($subscription->starts_at);
            \Illuminate\Support\Facades\Cache::forget("report_monthly_{$startsAt->year}_{$startsAt->month}");
        }
    }

    /**
     * Get pending subscriptions count
     */
    public function pendingCount()
    {
        Subscription::updateExpiredStatus();
        $count = Subscription::where('status', 'pending')->count();
        return response()->json(['count' => $count]);
    }

    /**
     * Approve subscription
     */
    public function approve(Request $request, $id)
    {
        $subscription = Subscription::findOrFail($id);

        if ($subscription->status !== 'pending') {
            return response()->json([
                'message' => 'Solo se pueden aprobar suscripciones pendientes'
            ], 400);
        }

        $subscription->approve($request->user()->id);
        $subscription->load(['user', 'plan']);

        // Notificar al usuario que su suscripción fue aprobada
        Notification::notifyUser($subscription, 'active');

        $this->invalidateSubscriptionCaches($subscription);

        return response()->json([
            'message' => 'Suscripción aprobada exitosamente',
            'subscription' => $subscription
        ]);
    }

    /**
     * Reject subscription
     */
    public function reject(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'reason' => 'nullable|string|max:500'
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $subscription = Subscription::findOrFail($id);

        if ($subscription->status !== 'pending') {
            return response()->json([
                'message' => 'Solo se pueden rechazar suscripciones pendientes'
            ], 400);
        }

        $subscription->reject($request->reason ?? 'Comprobante no válido');
        $subscription->load(['user', 'plan']);

        // Notificar al usuario que su suscripción fue rechazada
        Notification::notifyUser($subscription, 'rejected');

        $this->invalidateSubscriptionCaches($subscription);

        return response()->json([
            'message' => 'Suscripción rechazada',
            'subscription' => $subscription
        ]);
    }

    /**
     * Create subscription for a user (manual creation by admin)
     */
    public function create(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'user_id' => 'required_without:client_name|nullable|exists:users,id',
            'client_name' => 'required_without:user_id|nullable|string|max:100',
            'client_phone' => 'nullable|string|max:40',
            'client_email' => 'nullable|email|max:255',
            'subscription_plan_id' => 'required|exists:subscription_plans,id',
            'starts_at' => 'nullable|date',
            'ends_at' => 'nullable|date',
            'notes' => 'nullable|string'
        ], [
            'user_id.required_without' => 'Debes seleccionar un usuario o ingresar el nombre del nuevo cliente.',
            'client_name.required_without' => 'Debes ingresar el nombre completo del cliente.',
            'client_email.email' => 'El correo electrónico ingresado no tiene un formato válido.',
            'subscription_plan_id.required' => 'Debes seleccionar un plan de suscripción.',
            'subscription_plan_id.exists' => 'El plan de suscripción seleccionado no existe.',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $clientEmail = trim((string) $request->input('client_email', ''));
        if (!$request->filled('user_id') && $clientEmail !== '') {
            if (\App\Models\User::where('email', $clientEmail)->exists()) {
                return response()->json([
                    'message' => 'Ya existe un cliente registrado con ese correo electrónico. Búscalo en la pestaña "Usuario Registrado".'
                ], 422);
            }
        }

        if ($request->filled('user_id')) {
            // Verificar si el usuario ya tiene una suscripción activa vigente
            $existingSubscription = Subscription::where('user_id', $request->user_id)
                ->where('status', 'active')
                ->where(function ($q) {
                    $q->whereNull('ends_at')->orWhere('ends_at', '>', now());
                })
                ->first();

            if ($existingSubscription) {
                return response()->json([
                    'message' => 'El usuario ya tiene una suscripción activa'
                ], 400);
            }
        }

        $plan = \App\Models\SubscriptionPlan::findOrFail($request->subscription_plan_id);

        $duration = $plan->duration ?? 'monthly';
        $months = 1;
        if ($duration === 'quarterly') { $months = 3; }
        elseif ($duration === 'semiannual') { $months = 6; }
        elseif ($duration === 'annual' || $duration === 'yearly') { $months = 12; }
        elseif (is_numeric($duration)) { $months = (int)$duration; }

        $note = trim($request->input('notes', ''));

        $startsAt = now();
        if ($request->filled('starts_at')) {
            $parsedStart = \Carbon\Carbon::parse($request->input('starts_at'));
            $startsAt = $parsedStart->isToday() ? now() : $parsedStart->startOfDay();
        }

        $endsAt = $startsAt->copy()->addDays($months * 30);
        if ($request->filled('ends_at')) {
            $endsAt = \Carbon\Carbon::parse($request->input('ends_at'))->endOfDay();
        }

        $adminId = $request->user()->id;

        $subscription = \Illuminate\Support\Facades\DB::transaction(function () use ($request, $plan, $clientEmail, $note, $startsAt, $endsAt, $adminId) {
            if ($request->filled('user_id')) {
                $user = \App\Models\User::findOrFail($request->user_id);
                $userPhone = $user->phone ?? \App\Models\Order::where('user_id', $user->id)->whereNotNull('billing_phone')->latest()->value('billing_phone');
            } else {
                $clientName = trim((string) $request->input('client_name'));
                $clientPhone = trim((string) $request->input('client_phone', '')) ?: null;

                do {
                    $username = 'u' . base_convert((string) (time() % 100000000), 10, 36) . random_int(1000, 9999);
                } while (\App\Models\User::where('username', $username)->exists());

                $emailToStore = $clientEmail;
                if ($emailToStore === '') {
                    do {
                        $emailToStore = 'cliente_' . time() . '_' . random_int(1000, 9999) . '@gimnasio.com';
                    } while (\App\Models\User::where('email', $emailToStore)->exists());
                }

                $user = \App\Models\User::create([
                    'name' => mb_substr($clientName, 0, 100),
                    'username' => $username,
                    'email' => $emailToStore,
                    'password' => \Illuminate\Support\Str::random(24),
                    'role' => 'user',
                    'phone' => $clientPhone,
                    'is_active' => true,
                ]);

                $userRole = \App\Models\Role::where('name', 'user')->first();
                if ($userRole) {
                    $user->assignRole($userRole);
                }

                $userPhone = $clientPhone;
            }

            $subData = [
                'user_id' => $user->id,
                'subscription_plan_id' => $plan->id,
                'status' => 'active',
                'payment_method' => 'manual', // Indicar que fue creada manualmente
                'price' => $plan->price,
                'approved_by' => $adminId,
                'approved_at' => now(),
                'starts_at' => $startsAt,
                'ends_at' => $endsAt,
                'billing_name' => $user->name,
                'billing_email' => $user->email,
                'billing_phone' => $userPhone,
            ];

            if (!empty($note)) {
                if (\Illuminate\Support\Facades\Schema::hasColumn('subscriptions', 'notes')) {
                    $subData['notes'] = $note;
                }
                $subData['billing_address'] = '[NOTA]: ' . $note;
            }

            $created = Subscription::create($subData);

            if (!empty($note)) {
                // Guardado garantizado directo por si el create filtró atributos
                try {
                    if (\Illuminate\Support\Facades\Schema::hasColumn('subscriptions', 'notes')) {
                        $created->notes = $note;
                    }
                } catch (\Exception $e) {}
                $created->billing_address = '[NOTA]: ' . $note;
                $created->save();
            }

            return $created;
        });

        $this->invalidateSubscriptionCaches($subscription);

        return response()->json([
            'message' => 'Suscripción creada exitosamente',
            'subscription' => $subscription->refresh()->load(['user', 'plan'])
        ], 201);
    }

    /**
     * Renew subscription (manual renewal by trainer/admin)
     */
    public function renew(Request $request, $id)
    {
        $subscription = Subscription::with('plan')->findOrFail($id);
        $durationMonths = $subscription->getDurationMonths();

        // If the subscription is active and has not expired yet, extend from ends_at. Otherwise, starts from now.
        $baseDate = ($subscription->status === 'active' && $subscription->ends_at && $subscription->ends_at->isFuture()) 
            ? $subscription->ends_at 
            : now();

        $subscription->update([
            'status' => 'active',
            'starts_at' => now(),
            'ends_at' => $baseDate->copy()->addDays($durationMonths * 30),
            'approved_by' => $request->user()->id,
            'approved_at' => now()
        ]);

        $subscription->load(['user', 'plan']);
        Notification::notifyUser($subscription, 'active');

        $this->invalidateSubscriptionCaches($subscription);

        return response()->json([
            'message' => 'Suscripción renovada exitosamente',
            'subscription' => $subscription
        ]);
    }

    /**
     * Delete subscription
     */
    public function destroy($id)
    {
        $subscription = Subscription::with('plan')->findOrFail($id);
        Notification::notifyUser($subscription, 'deleted');
        $subscription->delete();

        $this->invalidateSubscriptionCaches($subscription);

        return response()->json([
            'message' => 'Suscripción eliminada exitosamente'
        ]);
    }

    /**
     * Update client phone for subscription & user
     */
    public function updatePhone(Request $request, $id)
    {
        $subscription = Subscription::with('user')->findOrFail($id);
        $phone = trim($request->input('phone', ''));
        if (!empty($phone)) {
            $subscription->update(['billing_phone' => $phone]);
            if ($subscription->user) {
                $subscription->user->update(['phone' => $phone]);
            }
        }
        return response()->json(['message' => 'Teléfono actualizado', 'phone' => $phone]);
    }

    /**
     * Update administrative notes for subscription
     */
    public function updateNotes(Request $request, $id)
    {
        $subscription = Subscription::findOrFail($id);
        $note = trim($request->input('notes', ''));

        if (\Illuminate\Support\Facades\Schema::hasColumn('subscriptions', 'notes')) {
            $subscription->notes = !empty($note) ? $note : null;
        } else {
            $subscription->billing_address = !empty($note) ? ('[NOTA]: ' . $note) : null;
        }
        $subscription->save();

        $this->invalidateSubscriptionCaches($subscription);

        return response()->json([
            'message' => 'Nota administrativa actualizada',
            'notes' => $subscription->notes,
            'subscription' => $subscription->load(['user', 'plan'])
        ]);
    }

    /**
     * Update client details (name, phone, email, notes) for a subscription & user
     */
    public function updateClientDetails(Request $request, $id)
    {
        $subscription = Subscription::with('user')->findOrFail($id);

        $name = trim($request->input('name', ''));
        $phone = trim($request->input('phone', ''));
        $email = trim($request->input('email', ''));
        $notes = $request->has('notes') ? trim($request->input('notes', '')) : null;

        $subUpdates = [];
        if (!empty($name)) $subUpdates['billing_name'] = $name;
        if (!empty($phone)) $subUpdates['billing_phone'] = $phone;
        if (!empty($email)) $subUpdates['billing_email'] = $email;

        if ($request->filled('starts_at')) {
            $parsedStart = \Carbon\Carbon::parse($request->input('starts_at'));
            $subUpdates['starts_at'] = $parsedStart->isToday() ? now() : $parsedStart->startOfDay();
        }
        if ($request->filled('ends_at')) {
            $parsedEnd = \Carbon\Carbon::parse($request->input('ends_at'))->endOfDay();
            $subUpdates['ends_at'] = $parsedEnd;
            if ($parsedEnd->isFuture() && $subscription->status === 'expired') {
                $subUpdates['status'] = 'active';
            } elseif ($parsedEnd->isPast() && $subscription->status === 'active') {
                $subUpdates['status'] = 'expired';
            }
        }

        if ($request->filled('subscription_plan_id')) {
            $plan = \App\Models\SubscriptionPlan::find($request->input('subscription_plan_id'));
            if ($plan) {
                $subUpdates['subscription_plan_id'] = $plan->id;
                $subUpdates['price'] = $plan->price;
            }
        }

        if ($request->has('notes')) {
            if (\Illuminate\Support\Facades\Schema::hasColumn('subscriptions', 'notes')) {
                $subUpdates['notes'] = !empty($notes) ? $notes : null;
            }
            $subUpdates['billing_address'] = !empty($notes) ? ('[NOTA]: ' . $notes) : null;
        }

        if (!empty($subUpdates)) {
            $subscription->update($subUpdates);
        }

        // Also update the underlying user if exists
        if ($subscription->user) {
            $userUpdates = [];
            if (!empty($name)) $userUpdates['name'] = $name;
            if (!empty($phone)) $userUpdates['phone'] = $phone;
            if (!empty($email) && $email !== $subscription->user->email) {
                $exists = \App\Models\User::where('email', $email)->where('id', '!=', $subscription->user->id)->exists();
                if (!$exists) {
                    $userUpdates['email'] = $email;
                }
            }
            if (!empty($userUpdates)) {
                $subscription->user->update($userUpdates);
            }
        }

        $subscription->refresh()->load(['user', 'plan']);

        $this->invalidateSubscriptionCaches($subscription);

        if ($subscription->user_id && (!empty($subUpdates) || !empty($userUpdates))) {
            $planChanged = array_key_exists('subscription_plan_id', $subUpdates);
            $datesChanged = array_key_exists('starts_at', $subUpdates) || array_key_exists('ends_at', $subUpdates);

            if ($planChanged || $datesChanged) {
                $planName = $subscription->plan?->name ?? 'actualizado';
                $endLabel = $subscription->ends_at ? $subscription->ends_at->format('d/m/Y') : 'actualizada';

                if ($planChanged && $datesChanged) {
                    $message = "Se actualizó tu suscripción (Plan: {$planName} · Vencimiento: {$endLabel}).";
                } elseif ($planChanged) {
                    $message = "Se actualizó tu plan de suscripción a {$planName}.";
                } else {
                    $message = "Se actualizó la fecha de vencimiento de tu suscripción al {$endLabel}.";
                }

                Notification::create([
                    'user_id' => $subscription->user_id,
                    'type' => 'subscription_updated',
                    'title' => 'Actualización en tu suscripción',
                    'message' => $message,
                    'data' => [
                        'subscription_id' => $subscription->id,
                        'plan_name' => $subscription->plan?->name,
                        'ends_at' => $subscription->ends_at?->toDateString(),
                        'status' => $subscription->status,
                    ],
                ]);
            }

            if (array_key_exists('ends_at', $subUpdates) && $subscription->status === 'active') {
                Subscription::notifyExpiring([7, 5, 3, 1], $subscription->user_id);
            }
        }

        return response()->json([
            'message' => 'Datos del cliente actualizados exitosamente',
            'subscription' => $subscription
        ]);
    }
}
