<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasApiTokens, HasFactory, Notifiable, \Spatie\Permission\Traits\HasRoles;

    protected $appends = ['profile_photo_url'];

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'username',
        'email',
        'google_id',
        'password',
        'role',
        'profile_photo',
        'phone',
        'is_active',
        'suspended_until',
        'billing_name',
        'billing_email',
        'billing_phone',
        'billing_id_number',
        'billing_city',
        'billing_address',
        'name_changed_at',
        'username_changed_at',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'suspended_until' => 'datetime',
            'name_changed_at' => 'datetime',
            'username_changed_at' => 'datetime',
        ];
    }

    public function subscriptions()
    {
        return $this->hasMany(Subscription::class);
    }

    public function notifications()
    {
        return $this->hasMany(Notification::class);
    }

    public function deviceTokens()
    {
        return $this->hasMany(DeviceToken::class);
    }
    // Accessor para la URL pública de la foto de perfil
    public function getProfilePhotoUrlAttribute()
    {
        if (!$this->profile_photo)
            return null;
        // Si ya es URL absoluta (Supabase o Render), devolverla tal cual
        if (str_starts_with($this->profile_photo, 'http')) {
            return $this->profile_photo;
        }
        // Ruta relativa: usar asset()
        return asset('storage/' . $this->profile_photo);
    }

    public function isAdmin(): bool
    {
        return in_array($this->role, ['admin', 'super_admin'], true)
            || $this->hasRole('admin')
            || $this->hasRole('super_admin'); // compatibilidad con registros existentes
    }

// Custom RBAC methods removed in favor of Spatie HasRoles
}
