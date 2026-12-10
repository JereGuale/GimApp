<?php

namespace App\Jobs;

use App\Models\Notification;
use App\Services\ExpoPushService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class SendExpoPushNotification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public readonly int $notificationId)
    {
    }

    public function handle(ExpoPushService $pushService): void
    {
        $notification = Notification::find($this->notificationId);
        if (!$notification) {
            return;
        }

        $pushService->sendForNotification($notification);
    }
}
