<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\URL;

class SupabaseStorage
{
    public const PRIVATE_PREFIX = 'private:';

    private string $projectUrl;
    private string $serviceKey;
    private string $bucket;
    private string $receiptsBucket;

    public function __construct()
    {
        $this->projectUrl = rtrim(config('supabase.url', 'https://edogsfwdluaubsfdknul.supabase.co'), '/');
        $this->serviceKey = config('supabase.service_key', '');
        $this->bucket = config('supabase.storage_bucket', 'gym-images');
        $this->receiptsBucket = config('supabase.receipts_bucket', 'gym-receipts');
    }

    /**
     * Upload raw binary data to the public Supabase Storage bucket.
     */
    public function uploadBinary(string $path, string $data, string $mimeType = 'image/jpeg'): ?string
    {
        $cleanPath = ltrim($path, '/');
        if (!$this->uploadObject($this->bucket, $cleanPath, $data, $mimeType)) {
            return null;
        }
        return $this->publicUrl($cleanPath);
    }

    /**
     * Upload raw binary data to the private receipts Supabase Storage bucket.
     * Returns an internal reference ("private:<path>") instead of a public URL.
     */
    public function uploadPrivateBinary(string $path, string $data, string $mimeType = 'image/jpeg'): ?string
    {
        $cleanPath = ltrim($path, '/');
        if (!$this->uploadObject($this->receiptsBucket, $cleanPath, $data, $mimeType)) {
            return null;
        }
        return self::PRIVATE_PREFIX . $cleanPath;
    }

    /**
     * Upload file from an UploadedFile object to the public bucket.
     */
    public function uploadFile(UploadedFile $file, string $path): ?string
    {
        $read = $this->readUploadedBytes($file, $path);
        if ($read === null) {
            return null;
        }
        return $this->uploadBinary($path, $read['data'], $read['mime']);
    }

    /**
     * Upload a receipt file from an UploadedFile object to the private receipts bucket.
     */
    public function uploadPrivateFile(UploadedFile $file, string $path): ?string
    {
        $read = $this->readUploadedBytes($file, $path);
        if ($read === null) {
            return null;
        }
        return $this->uploadPrivateBinary($path, $read['data'], $read['mime']);
    }

    /**
     * Download an object from the private receipts bucket using the service key.
     *
     * @return array{body: string, content_type: string}|null
     */
    public function downloadPrivate(string $path): ?array
    {
        $cleanPath = ltrim($path, '/');
        if (!self::isSafeReceiptPath($cleanPath) || !$this->isConfigured()) {
            return null;
        }

        try {
            $url = "{$this->projectUrl}/storage/v1/object/authenticated/{$this->receiptsBucket}/{$cleanPath}";

            $ch = curl_init();
            curl_setopt_array($ch, [
                CURLOPT_URL => $url,
                CURLOPT_HTTPGET => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_SSL_VERIFYPEER => false,
                CURLOPT_SSL_VERIFYHOST => 0,
                CURLOPT_HTTPHEADER => [
                    "Authorization: Bearer {$this->serviceKey}",
                ],
            ]);

            $body = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $contentType = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
            $curlError = curl_error($ch);
            curl_close($ch);

            if ($curlError || $httpCode !== 200 || $body === false) {
                Log::warning('Supabase private download failed', [
                    'status' => $httpCode,
                    'error' => $curlError,
                    'path' => $cleanPath,
                ]);
                return null;
            }

            if (empty($contentType) || str_contains($contentType, 'octet-stream')) {
                $contentType = self::guessMimeFromPath($cleanPath);
            }

            return [
                'body' => $body,
                'content_type' => $contentType,
            ];
        } catch (\Throwable $e) {
            Log::error('Supabase private download exception: ' . $e->getMessage());
            return null;
        }
    }

    /**
     * Get public URL for an object stored in the public bucket.
     */
    public function publicUrl(string $path): string
    {
        return "{$this->projectUrl}/storage/v1/object/public/{$this->bucket}/" . ltrim($path, '/');
    }

    /**
     * Check if service key is configured.
     */
    public function isConfigured(): bool
    {
        return !empty($this->serviceKey);
    }

    public static function isPrivateRef(?string $value): bool
    {
        return !empty($value) && str_starts_with($value, self::PRIVATE_PREFIX);
    }

    public static function stripPrivatePrefix(string $value): string
    {
        return ltrim(substr($value, strlen(self::PRIVATE_PREFIX)), '/');
    }

    public static function isSafeReceiptPath(string $path): bool
    {
        $clean = str_replace('\\', '/', ltrim($path, '/'));
        if ($clean === '' || str_contains($clean, '..') || str_contains($clean, "\0")) {
            return false;
        }
        return str_starts_with($clean, 'receipts/') || str_starts_with($clean, 'order_receipts/');
    }

    public static function resolveReceiptUrl(?string $paymentReceipt, int $ttlMinutes = 60): ?string
    {
        if (empty($paymentReceipt)) {
            return null;
        }

        if (self::isPrivateRef($paymentReceipt)) {
            $cleanPath = self::stripPrivatePrefix($paymentReceipt);
            if (!self::isSafeReceiptPath($cleanPath)) {
                return null;
            }

            return URL::temporarySignedRoute(
                'api.receipts.view',
                now()->addMinutes($ttlMinutes),
                ['path' => $cleanPath]
            );
        }

        if (str_starts_with($paymentReceipt, 'http')) {
            return $paymentReceipt;
        }

        return asset('storage/' . ltrim($paymentReceipt, '/'));
    }

    private function uploadObject(string $bucket, string $cleanPath, string $data, string $mimeType): bool
    {
        try {
            $url = "{$this->projectUrl}/storage/v1/object/{$bucket}/{$cleanPath}";

            $ch = curl_init();
            curl_setopt_array($ch, [
                CURLOPT_URL => $url,
                CURLOPT_CUSTOMREQUEST => 'POST',
                CURLOPT_POSTFIELDS => $data,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_SSL_VERIFYPEER => false,
                CURLOPT_SSL_VERIFYHOST => 0,
                CURLOPT_HTTPHEADER => [
                    "Authorization: Bearer {$this->serviceKey}",
                    "Content-Type: {$mimeType}",
                    "x-upsert: true",
                    "Content-Length: " . strlen($data),
                ],
            ]);

            $response = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $curlError = curl_error($ch);
            curl_close($ch);

            if ($curlError) {
                Log::error('Supabase cURL error', ['error' => $curlError, 'bucket' => $bucket, 'path' => $cleanPath]);
                return false;
            }

            if ($httpCode === 200 || $httpCode === 201) {
                Log::info('Supabase upload success', ['bucket' => $bucket, 'path' => $cleanPath, 'status' => $httpCode]);
                return true;
            }

            Log::error('Supabase upload failed', [
                'bucket' => $bucket,
                'status' => $httpCode,
                'body' => $response,
                'path' => $cleanPath,
            ]);
            return false;
        } catch (\Throwable $e) {
            Log::error('Supabase upload exception: ' . $e->getMessage());
            return false;
        }
    }

    /**
     * @return array{data: string, mime: string}|null
     */
    private function readUploadedBytes(UploadedFile $file, string $path): ?array
    {
        $data = file_get_contents($file->getRealPath());
        if ($data === false) {
            Log::error('Could not read uploaded file', ['path' => $path]);
            return null;
        }

        return [
            'data' => $data,
            'mime' => $file->getMimeType() ?? 'image/jpeg',
        ];
    }

    private static function guessMimeFromPath(string $path): string
    {
        return match (strtolower(pathinfo($path, PATHINFO_EXTENSION))) {
            'png' => 'image/png',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            default => 'image/jpeg',
        };
    }
}
