<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;

class BrevoMailService
{
    public function isConfigured(): bool
    {
        return !empty(config('services.brevo.key')) && !empty(config('mail.from.address'));
    }

    public function send(
        string $toEmail,
        string $subject,
        string $textContent,
        ?string $htmlContent = null,
        ?string $toName = null
    ): void {
        $apiKey = (string) config('services.brevo.key');
        $fromAddress = (string) config('mail.from.address');
        $fromName = (string) (config('mail.from.name') ?: 'GigaFit Gym');

        $payload = [
            'sender' => [
                'name' => $fromName,
                'email' => $fromAddress,
            ],
            'to' => [
                array_filter([
                    'email' => $toEmail,
                    'name' => $toName,
                ]),
            ],
            'subject' => $subject,
            'textContent' => $textContent,
        ];

        if (!empty($htmlContent)) {
            $payload['htmlContent'] = $htmlContent;
        }

        $response = Http::timeout(15)
            ->withHeaders([
                'api-key' => $apiKey,
                'accept' => 'application/json',
                'content-type' => 'application/json',
            ])
            ->post('https://api.brevo.com/v3/smtp/email', $payload);

        if (!$response->successful()) {
            throw new \RuntimeException('Brevo API error (' . $response->status() . '): ' . $response->body());
        }
    }
}
