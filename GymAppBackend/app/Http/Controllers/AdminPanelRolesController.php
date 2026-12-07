<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;

class AdminPanelRolesController extends Controller
{
    // Listar todos los usuarios y sus roles (con soporte para búsqueda en vivo)
    public function listUsers(Request $request)
    {
        $query = User::with('roles');

        if ($request->filled('search')) {
            $search = trim($request->search);
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%")
                  ->orWhere('phone', 'like', "%{$search}%")
                  ->orWhere('billing_id_number', 'like', "%{$search}%");
            });
        }

        if ($request->has('limit')) {
            $query->limit((int)$request->limit);
        }

        $users = $query->orderBy('name')->get();
        return response()->json($users);
    }

    // Listar roles activos del sistema (admin y user)
    public function listRoles()
    {
        $roles = Role::where('is_active', true)->whereIn('name', ['admin', 'user'])->get();
        return response()->json($roles);
    }

    // Cambiar el rol de un usuario (solo admin, no a sí mismo)
    public function changeUserRole(Request $request, User $user)
    {
        $authUser = Auth::user();
        if (!$authUser->isAdmin()) {
            return response()->json(['error' => 'No autorizado'], 403);
        }
        if ($authUser->id === $user->id) {
            return response()->json(['error' => 'No puedes cambiar tu propio rol'], 403);
        }
        $validator = Validator::make($request->all(), [
            'role' => 'required|in:admin,user|exists:roles,name'
        ]);
        if ($validator->fails()) {
            return response()->json(['error' => $validator->errors()], 422);
        }
        $user->update(['role' => $request->role]);
        $user->syncRoles([$request->role]);
        return response()->json(['success' => true, 'user' => $user->fresh('roles')]);
    }

    // Listar matriz de permisos por rol
    public function rolesPermissionsMatrix()
    {
        $roles = Role::with('permissions')->where('is_active', true)->whereIn('name', ['admin', 'user'])->get();
        return response()->json($roles);
    }
}
