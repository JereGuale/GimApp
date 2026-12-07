<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\Permission;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run()
    {
        // Crear roles base (solo admin y user)
        $admin = Role::updateOrCreate(
            ['name' => 'admin'],
            [
                'display_name' => 'Administrador',
                'description' => 'Administrador del gimnasio',
                'is_active' => true,
            ]
        );

        $user = Role::updateOrCreate(
            ['name' => 'user'],
            [
                'display_name' => 'Cliente',
                'description' => 'Cliente regular del gimnasio',
                'is_active' => true,
            ]
        );

        // El Administrador tiene todos los permisos del sistema
        $allPermissions = Permission::all();
        $admin->permissions()->sync($allPermissions->pluck('id'));

        // El Cliente tiene permisos básicos de consulta
        $userPermissions = Permission::whereIn('name', [
            'view_products',
            'view_categories',
        ])->get();
        $user->permissions()->sync($userPermissions->pluck('id'));

        $this->command->info('Roles y permisos asignados exitosamente.');
    }
}
