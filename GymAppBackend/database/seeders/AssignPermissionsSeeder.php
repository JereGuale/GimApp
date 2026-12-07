<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Role;
use App\Models\Permission;

class AssignPermissionsSeeder extends Seeder
{
    /**
     * Assign permissions to existing roles.
     *
     * This seeder assigns appropriate permissions to each role.
     */
    public function run(): void
    {
        // Get all roles
        $admin = Role::where('name', 'admin')->first();
        $user = Role::where('name', 'user')->first();

        if (!$admin || !$user) {
            $this->command->error('❌ Roles no encontrados. Ejecuta RoleSeeder primero.');
            return;
        }

        // Get all permissions
        $allPermissions = Permission::all();
        $admin->permissions()->sync($allPermissions->pluck('id'));
        $this->command->info('✅ Admin: ' . $allPermissions->count() . ' permisos asignados');

        // Regular User gets only view permissions for their own data
        $userPermissions = Permission::whereIn('name', [
            'products.view',
            'categories.view',
            'subscriptions.view',
            'banners.view',
        ])->get();

        $user->permissions()->sync($userPermissions->pluck('id'));
        $this->command->info('✅ User: ' . $userPermissions->count() . ' permisos asignados');
    }
}
