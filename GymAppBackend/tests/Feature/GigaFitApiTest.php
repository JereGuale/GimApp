<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Notification;
use App\Models\Product;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class GigaFitApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_ping_endpoint_returns_ok(): void
    {
        $response = $this->getJson('/api/ping');

        $response->assertOk()
            ->assertJson(['status' => 'ok']);
    }

    public function test_unauthenticated_requests_are_rejected(): void
    {
        $this->getJson('/api/home')->assertUnauthorized();
        $this->getJson('/api/admin/subscriptions')->assertUnauthorized();
    }

    public function test_client_user_cannot_access_admin_endpoints(): void
    {
        $client = User::factory()->create(['role' => 'user']);
        Sanctum::actingAs($client);

        $this->getJson('/api/admin/subscriptions')->assertForbidden();
        $this->getJson('/api/admin/products')->assertForbidden();
        $this->getJson('/api/admin/roles')->assertForbidden();
        $this->getJson('/api/admin/settings')->assertForbidden();
    }

    public function test_admin_user_can_access_admin_endpoints(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        Sanctum::actingAs($admin);

        $this->getJson('/api/admin/subscriptions')->assertOk();
        $this->getJson('/api/admin/products')->assertOk();
        $this->getJson('/api/admin/orders')->assertOk();
        $this->getJson('/api/admin/settings')->assertOk();
        $this->getJson('/api/admin/roles')->assertOk();
    }

    public function test_order_rejects_card_payment_method(): void
    {
        $client = User::factory()->create(['role' => 'user']);
        $category = Category::create(['name' => 'Suplementos']);
        $product = Product::create([
            'name' => 'Proteína Whey',
            'description' => '1 kg',
            'price' => 45.00,
            'category_id' => $category->id,
            'stock' => 10,
            'status' => 'active',
        ]);

        Sanctum::actingAs($client);

        $response = $this->postJson('/api/orders', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 1],
            ],
            'payment_method' => 'card',
        ]);

        $response->assertStatus(422);
        $this->assertEquals(10, $product->fresh()->stock);
    }

    public function test_order_validates_stock_on_creation_and_decrements_only_upon_admin_approval(): void
    {
        $client = User::factory()->create(['role' => 'user']);
        $admin = User::factory()->create(['role' => 'admin']);
        $category = Category::create(['name' => 'Suplementos']);
        $product = Product::create([
            'name' => 'Creatina Monohidratada',
            'description' => '300 g',
            'price' => 25.00,
            'category_id' => $category->id,
            'stock' => 5,
            'status' => 'active',
        ]);

        Sanctum::actingAs($client);

        // Exceso de stock rechazado al crear el pedido
        $this->postJson('/api/orders', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 10],
            ],
            'payment_method' => 'transfer',
        ])->assertStatus(422);

        // Creación válida por transferencia: permanece pending y NO descuenta stock
        $createResponse = $this->postJson('/api/orders', [
            'items' => [
                ['product_id' => $product->id, 'quantity' => 2],
            ],
            'payment_method' => 'transfer',
        ]);

        $createResponse->assertCreated()
            ->assertJsonPath('order.status', 'pending');

        $orderId = $createResponse->json('order.id');
        $this->assertEquals(5, $product->fresh()->stock);

        // Aprobación por administrador: cambia a approved, descuenta stock y notifica
        Sanctum::actingAs($admin);

        $approveResponse = $this->postJson("/api/admin/orders/{$orderId}/approve");
        $approveResponse->assertOk()
            ->assertJsonPath('order.status', 'approved');

        $this->assertEquals(3, $product->fresh()->stock);
        $this->assertTrue(
            Notification::where('user_id', $client->id)
                ->where('type', 'order_approved')
                ->exists()
        );
    }

    public function test_admin_can_create_manual_subscription_for_new_client_without_verification_code(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $plan = SubscriptionPlan::create([
            'name' => 'Plan Estudiantil',
            'description' => 'Mensual estudiantil',
            'price' => 20.00,
            'duration' => 'monthly',
            'status' => 'active',
        ]);

        Sanctum::actingAs($admin);

        $response = $this->postJson('/api/admin/subscriptions/create', [
            'client_name' => 'Paola Charcopa',
            'client_phone' => null,
            'client_email' => null,
            'subscription_plan_id' => $plan->id,
            'starts_at' => '2026-12-10',
            'ends_at' => '2026-12-25',
        ]);

        $response->assertCreated()
            ->assertJsonPath('subscription.status', 'active')
            ->assertJsonPath('subscription.payment_method', 'manual')
            ->assertJsonPath('subscription.user.name', 'Paola Charcopa');

        $createdUser = User::where('name', 'Paola Charcopa')->first();
        $this->assertNotNull($createdUser);
        $this->assertEquals('user', $createdUser->role);
        $this->assertTrue(
            Subscription::where('user_id', $createdUser->id)
                ->where('subscription_plan_id', $plan->id)
                ->where('status', 'active')
                ->exists()
        );

        // Verificar que aparezca de inmediato en el reporte mensual (Membresías Vendidas)
        $monthlyResponse = $this->getJson('/api/admin/reports/monthly?month=12&year=2026');
        $monthlyResponse->assertOk()
            ->assertJsonFragment(['name' => 'Paola Charcopa']);
    }

    public function test_admin_manual_subscription_rejects_duplicate_client_email(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        User::factory()->create(['email' => 'existente@gmail.com']);
        $plan = SubscriptionPlan::create([
            'name' => 'Plan Mensual',
            'description' => 'Mensual',
            'price' => 25.00,
            'duration' => 'monthly',
            'status' => 'active',
        ]);

        Sanctum::actingAs($admin);

        $this->postJson('/api/admin/subscriptions/create', [
            'client_name' => 'Cliente Duplicado',
            'client_email' => 'existente@gmail.com',
            'subscription_plan_id' => $plan->id,
        ])->assertStatus(422);
    }

    public function test_google_callback_endpoint_returns_mobile_redirect_page(): void
    {
        $response = $this->get('/api/auth/google/callback');

        $response->assertOk();
        $this->assertStringContainsString('text/html', (string) $response->headers->get('Content-Type'));
        $response->assertSee('gymapp://auth/google', false);
        $response->assertSee('mobile_redirect:', false);
    }
}
