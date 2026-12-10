<?php

namespace App\Services;

use App\Models\DeviceToken;
use App\Models\Notification;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ExpoPushService
{
    private const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

    public function sendForNotification(Notification $notification): void
    {
        $tokens = DeviceToken::where('user_id', $notification->user_id)
            ->pluck('token')
            ->filter()
            ->values()
            ->all();

        if (empty($tokens)) {
            return;
        }

        $payloadData = array_merge($notification->data ?? [], [
            'notificationId' => $notification->id,
            'type' => $notification->type,
        ]);

        foreach (array_chunk($tokens, 100) as $chunk) {
            $messages = array_map(fn (string $token) => [
                'to' => $token,
                'sound' => 'default',
                'title' => $notification->title ?: 'GigaFit Gym',
                'body' => $notification->message ?: 'Tienes una nueva notificación.',
                'channelId' => 'gigafit-alerts',
                'priority' => 'high',
                'data' => $payloadData,
            ], $chunk);

            try {
                $response = Http::acceptJson()
                    ->asJson()
                    ->timeout(10)
                    ->post(self::EXPO_PUSH_URL, $messages);

                if (!$response->successful()) {
                    Log::warning('Expo push request failed', [
                        'status' => $response->status(),
                        'body' => $response->body(),
                    ]);
                    continue;
                }

                $tickets = $response->json('data');
                if (!is_array($tickets)) {
                    continue;
                }

                $invalidTokens = [];
                foreach ($tickets as $index => $ticket) {
                    $errorCode = $ticket['details']['error'] ?? null;
                    if (($ticket['status'] ?? null) === 'error' && $errorCode === 'DeviceNotRegistered' && isset($chunk[$index])) {
                        $invalidTokens[] = $chunk[$index];
                    }
                }

                if (!empty($invalidTokens)) {
                    DeviceToken::whereIn('token', $invalidTokens)->delete();
                }
            } catch (\Throwable $e) {
                Log::warning('Error sending Expo push notification: ' . $e->getMessage());
            }
        }
    }
}
