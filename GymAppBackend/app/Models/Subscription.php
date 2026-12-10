<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Subscription extends Model
{
    protected $fillable = [
        'user_id',
        'subscription_plan_id',
        'status',
        'payment_method',
        'payment_receipt',
        'approved_by',
        'approved_at',
        'rejection_reason',
        'starts_at',
        'ends_at',
        'price',
        'billing_name',
        'billing_email',
        'billing_phone',
        'billing_id_number',
        'billing_city',
        'billing_address',
        'notes',
    ];

    protected $casts = [
        'price' => 'decimal:2',
        'starts_at' => 'datetime',
        'ends_at' => 'datetime',
        'approved_at' => 'datetime',
        'card_data' => 'encrypted'
    ];

    protected $hidden = [
        'card_data'
    ];

    protected $appends = [
        'resolved_phone',
        'notes',
        'receipt_url',
    ];

    public function getNotesAttribute($value)
    {
        if ($value !== null && $value !== '') {
            return $value;
        }
        // Fallback si la columna notes aún no existe en DB y se guardó en billing_address
        if (!empty($this->attributes['billing_address']) && str_starts_with($this->attributes['billing_address'], '[NOTA]: ')) {
            return substr($this->attributes['billing_address'], 8);
        }
        return null;
    }

    public function getResolvedPhoneAttribute()
    {
        if (!empty($this->billing_phone)) {
            return $this->billing_phone;
        }
        if ($this->relationLoaded('user') && !empty($this->user?->phone)) {
            return $this->user->phone;
        }
        return $this->billing_phone ?: ($this->user?->phone ?? null);
    }

    public function getReceiptUrlAttribute()
    {
        if (!$this->payment_receipt) {
            return null;
        }

        if (str_starts_with($this->payment_receipt, 'http')) {
            return $this->payment_receipt;
        }

        return asset('storage/' . $this->payment_receipt);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function plan()
    {
        return $this->belongsTo(SubscriptionPlan::class , 'subscription_plan_id');
    }

    public function approvedBy()
    {
        return $this->belongsTo(User::class , 'approved_by');
    }

    // Scopes
    public function scopePending($query)
    {
        return $query->where('status', 'pending');
    }

    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    public function scopeExpired($query)
    {
        return $query->where('status', 'expired');
    }

    public function scopeExpiringSoon($query, int $days = 7)
    {
        return $query->where('status', 'active')
            ->whereNotNull('ends_at')
            ->where('ends_at', '>=', now())
            ->where('ends_at', '<=', now()->addDays($days));
    }

    public function scopeRejected($query)
    {
        return $query->where('status', 'rejected');
    }

    /**
     * Update active subscriptions whose ends_at is in the past to expired status
     * Throttled via Cache to avoid repeated remote DB updates on every request
     */
    public static function updateExpiredStatus(bool $force = false): int
    {
        if (!$force) {
            return (int) \Illuminate\Support\Facades\Cache::remember('subs_expired_checked', 300, function () {
                return static::where('status', 'active')
                    ->whereNotNull('ends_at')
                    ->where('ends_at', '<', now())
                    ->update(['status' => 'expired']);
            });
        }

        \Illuminate\Support\Facades\Cache::forget('subs_expired_checked');
        return (int) static::where('status', 'active')
            ->whereNotNull('ends_at')
            ->where('ends_at', '<', now())
            ->update(['status' => 'expired']);
    }

    /**
     * Send expiring-soon notifications once per milestone (e.g. 7, 5, 3, 1 days)
     */
    public static function notifyExpiring(array $milestones = [7, 5, 3, 1], ?int $userId = null): int
    {
        if (empty($milestones)) {
            return 0;
        }

        $today = now()->startOfDay();
        $minDate = $today->copy()->addDays(min($milestones))->startOfDay();
        $maxDate = $today->copy()->addDays(max($milestones))->endOfDay();

        $query = static::with(['plan'])
            ->where('status', 'active')
            ->whereNotNull('ends_at')
            ->whereBetween('ends_at', [$minDate, $maxDate]);

        if ($userId !== null) {
            $query->where('user_id', $userId);
        }

        $created = 0;

        foreach ($query->get() as $subscription) {
            $daysRemaining = (int) $today->diffInDays($subscription->ends_at->copy()->startOfDay(), false);
            if (!in_array($daysRemaining, $milestones, true)) {
                continue;
            }

            $alreadyNotified = Notification::where('user_id', $subscription->user_id)
                ->where('type', 'subscription_expiring')
                ->where('data->subscription_id', $subscription->id)
                ->where(function ($q) use ($daysRemaining) {
                    $q->where('data->days_remaining', $daysRemaining)
                        ->orWhere('data->days', $daysRemaining);
                })
                ->exists();

            if ($alreadyNotified) {
                continue;
            }

            $planName = $subscription->plan?->name ?? 'tu plan';
            $daysLabel = $daysRemaining === 1 ? '1 día' : "{$daysRemaining} días";

            Notification::create([
                'user_id' => $subscription->user_id,
                'type' => 'subscription_expiring',
                'title' => 'Tu suscripción está por vencer',
                'message' => "A tu suscripción {$planName} le queda" . ($daysRemaining === 1 ? '' : 'n') . " {$daysLabel}. Renueva a tiempo para mantener tu acceso.",
                'data' => [
                    'subscription_id' => $subscription->id,
                    'plan_name' => $planName,
                    'ends_at' => $subscription->ends_at?->toDateString(),
                    'days_remaining' => $daysRemaining,
                ],
            ]);
            $created++;
        }

        return $created;
    }

    // Helper methods
    public function getDurationMonths()
    {
        $duration = $this->plan ? $this->plan->duration : 'monthly';
        if ($duration === 'quarterly') {
            return 3;
        }
        if ($duration === 'semiannual') {
            return 6;
        }
        if ($duration === 'annual' || $duration === 'yearly') {
            return 12;
        }
        if (is_numeric($duration)) {
            return (int)$duration;
        }
        return 1; // default to 1 month for 'monthly' or fallback
    }

    public function approve($approverId)
    {
        $previousActive = static::where('user_id', $this->user_id)
            ->where('id', '!=', $this->id)
            ->where('status', 'active')
            ->first();

        $baseDate = ($previousActive && $previousActive->ends_at && $previousActive->ends_at->isFuture())
            ? $previousActive->ends_at->copy()
            : now();

        if ($previousActive) {
            $previousActive->update(['status' => 'expired']);
        }

        $this->update([
            'status' => 'active',
            'approved_by' => $approverId,
            'approved_at' => now(),
            'starts_at' => now(),
            'ends_at' => $baseDate->addDays($this->getDurationMonths() * 30),
        ]);
    }

    public function reject($reason = null)
    {
        $this->update([
            'status' => 'rejected',
            'rejection_reason' => $reason ?? 'Comprobante no válido'
        ]);
    }
}
