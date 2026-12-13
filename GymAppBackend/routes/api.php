<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CatalogController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\HomeController;
use App\Http\Controllers\Api\LocationController;
use App\Http\Controllers\Api\OfferController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\PromotionController;
use App\Http\Controllers\Api\BannerController;
use App\Http\Controllers\Api\SettingController;
use App\Http\Controllers\Api\SubscriptionController;
use App\Http\Controllers\Api\SubscriptionPlanController;
use App\Http\Controllers\Api\AdminMetricsController;
use App\Http\Controllers\Api\AdminUserController;
use App\Http\Controllers\Api\AdminSubscriptionController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\ReceiptController;

Route::post('/login', [AuthController::class, 'login']);

Route::post('/register', [AuthController::class, 'register']);
Route::post('/register/request-code', [AuthController::class, 'requestRegistrationCode']);

Route::post('/auth/google', [AuthController::class, 'googleAuth']);
Route::get('/auth/google/callback', [AuthController::class, 'googleCallback']);

Route::post('/password/request-reset', [PasswordResetController::class, 'requestReset']);
Route::post('/password/verify-code', [PasswordResetController::class, 'verifyCode']);
Route::post('/password/reset', [PasswordResetController::class, 'reset']);

// Public catalog and banner routes (Guest access)
Route::get('/categories', [CatalogController::class, 'categories']);
Route::get('/categories/{id}/products', [CatalogController::class, 'categoryProducts']);
Route::get('/subscription/plans', [CatalogController::class, 'subscriptionPlans']);
Route::get('/banners/active', [BannerController::class, 'getActiveBanners']);
Route::get('/offers/active', [OfferController::class, 'active']);

// Endpoint público de salud / keepalive (ejecuta consulta real, actualiza expiraciones y notifica vencimientos próximos)
Route::get('/ping', function () {
    try {
        \Illuminate\Support\Facades\DB::select('SELECT 1');
        $updated = \App\Models\Subscription::updateExpiredStatus(true);
        $expiringNotified = \App\Models\Subscription::notifyExpiring([7, 5, 3, 1]);
        return response()->json([
            'status' => 'ok',
            'database' => 'connected',
            'expired_updated' => $updated,
            'expiring_notified' => $expiringNotified,
            'timestamp' => now()->toIso8601String(),
        ]);
    } catch (\Throwable $e) {
        return response()->json([
            'status' => 'error',
            'database' => 'failed',
            'message' => $e->getMessage(),
            'timestamp' => now()->toIso8601String(),
        ], 500);
    }
});

Route::get('/settings/public', [SettingController::class, 'indexPublic']);
Route::get('/receipts/view', [ReceiptController::class, 'show'])->name('api.receipts.view');

Route::middleware('auth:sanctum')->group(function () {
    // Rutas del cliente autenticado (app móvil)
    Route::get('/home', [HomeController::class, 'index']);
    Route::get('/subscription/my', [SubscriptionController::class, 'my']);
    Route::get('/subscription/history', [SubscriptionController::class, 'history']);
    Route::post('/subscription/subscribe', [SubscriptionController::class, 'store']);
    Route::post('/subscription/{id}/upload-receipt', [SubscriptionController::class, 'uploadReceipt']);

    // Perfil de usuario
    Route::post('/profile/photo', [AuthController::class, 'uploadPhoto']);
    Route::get('/profile', [AuthController::class, 'profile']);
    Route::put('/profile', [AuthController::class, 'updateProfile']);
    Route::put('/profile/password', [AuthController::class, 'changePassword']);
    Route::delete('/profile', [AuthController::class, 'deleteAccount']);

    // Notificaciones internas
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::post('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllAsRead']);
    Route::delete('/notifications', [NotificationController::class, 'destroyBulk']);
    Route::delete('/notifications/{id}', [NotificationController::class, 'destroy']);
    Route::post('/device-tokens', [NotificationController::class, 'registerDeviceToken']);
    Route::delete('/device-tokens', [NotificationController::class, 'unregisterDeviceToken']);

    // Pedidos del cliente
    Route::post('/orders', [OrderController::class, 'store']);
    Route::post('/orders/{id}/upload-receipt', [OrderController::class, 'uploadReceipt']);
    Route::get('/orders/my', [OrderController::class, 'myOrders']);

    // Rutas exclusivas de administración (panel web protegido por AdminMiddleware)
    Route::middleware('admin')->group(function () {
        // Roles y matriz de permisos (solo admin y user)
        Route::get('/admin/roles', [\App\Http\Controllers\AdminPanelRolesController::class, 'listRoles']);
        Route::post('/admin/users/{user}/role', [\App\Http\Controllers\AdminPanelRolesController::class, 'changeUserRole']);
        Route::get('/admin/roles/permissions', [\App\Http\Controllers\AdminPanelRolesController::class, 'rolesPermissionsMatrix']);

        // Banners
        Route::get('/admin/banners', [BannerController::class, 'getAllBanners']);
        Route::post('/admin/banners', [BannerController::class, 'createBanner']);
        Route::put('/admin/banners/{id}', [BannerController::class, 'updateBanner']);
        Route::post('/admin/banners/{id}/image', [BannerController::class, 'uploadBannerImage']);
        Route::delete('/admin/banners/{id}/image', [BannerController::class, 'deleteBannerImage']);
        Route::delete('/admin/banners/{id}', [BannerController::class, 'deleteBanner']);

        // Gestión administrativa de suscripciones
        Route::get('/admin/subscriptions', [AdminSubscriptionController::class, 'index']);
        Route::get('/admin/subscriptions/pending-count', [AdminSubscriptionController::class, 'pendingCount']);
        Route::post('/admin/subscriptions/{id}/approve', [AdminSubscriptionController::class, 'approve']);
        Route::post('/admin/subscriptions/{id}/reject', [AdminSubscriptionController::class, 'reject']);
        Route::post('/admin/subscriptions/{id}/renew', [AdminSubscriptionController::class, 'renew']);
        Route::delete('/admin/subscriptions/{id}', [AdminSubscriptionController::class, 'destroy']);
        Route::post('/admin/subscriptions/create', [AdminSubscriptionController::class, 'create']);
        Route::post('/admin/subscriptions/{id}/phone', [AdminSubscriptionController::class, 'updatePhone']);
        Route::post('/admin/subscriptions/{id}/notes', [AdminSubscriptionController::class, 'updateNotes']);
        Route::post('/admin/subscriptions/{id}/client-details', [AdminSubscriptionController::class, 'updateClientDetails']);

        // Gestión de usuarios
        Route::get('/admin/users', [AdminUserController::class, 'index']);
        Route::get('/admin/users/list', [AdminUserController::class, 'index']);
        Route::put('/admin/users/{id}/manage', [AdminUserController::class, 'update']);
        Route::put('/admin/users/{id}', [AdminUserController::class, 'update']);
        Route::post('/admin/users/{id}/cancel-subscription', [AdminUserController::class, 'cancelSubscription']);

        // Catálogo, planes, promociones y configuración
        Route::apiResource('admin/categories', CategoryController::class);
        Route::apiResource('admin/products', ProductController::class);
        Route::apiResource('admin/subscription-plans', SubscriptionPlanController::class);
        Route::apiResource('admin/promotions', PromotionController::class);
        Route::apiResource('admin/locations', LocationController::class);
        Route::apiResource('admin/offers', OfferController::class);

        // Reportes
        Route::prefix('admin/reports')->group(function () {
            Route::get('/dashboard', [ReportController::class, 'dashboard']);
            Route::get('/daily', [ReportController::class, 'daily']);
            Route::post('/daily', [ReportController::class, 'storeDaily']);
            Route::delete('/daily/{id}', [ReportController::class, 'deleteDaily']);
            Route::get('/monthly', [ReportController::class, 'monthly']);
        });

        // Pedidos (administración)
        Route::get('/admin/orders', [OrderController::class, 'index']);
        Route::get('/admin/orders/pending-count', [OrderController::class, 'pendingCount']);
        Route::post('/admin/orders/{id}/approve', [OrderController::class, 'approve']);
        Route::post('/admin/orders/{id}/reject', [OrderController::class, 'reject']);
        Route::post('/admin/orders/{id}/status', [OrderController::class, 'updateStatus']);
        Route::delete('/admin/orders/{id}', [OrderController::class, 'destroy']);

        // Métricas y ajustes
        Route::get('/admin/metrics', [AdminMetricsController::class, 'index']);
        Route::get('/admin/settings', [SettingController::class, 'index']);
        Route::post('/admin/settings', [SettingController::class, 'upsert']);
    });
});
