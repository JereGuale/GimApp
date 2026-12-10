<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use App\Models\Notification;
use App\Models\Subscription;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('subscriptions:update-expired', function () {
    $count = \App\Models\Subscription::updateExpiredStatus();
    $this->info("Se actualizaron {$count} suscripciones expiradas a estado 'expired'.");
})->purpose('Actualiza las suscripciones vencidas a estado expired');

Artisan::command('subscriptions:notify-expiring {--days=7 : Días antes del vencimiento}', function () {
    $days = max(1, (int) $this->option('days'));
    $created = Subscription::notifyExpiring([$days]);

    $this->info("Se crearon {$created} notificaciones de vencimiento.");
})->purpose('Notifica al usuario cuando su membresía vence en el número de días indicado');

Schedule::command('subscriptions:notify-expiring --days=7')->dailyAt('09:00');
