<?php

namespace App\Models\Concerns;

use App\Services\SupabaseStorage;

trait ResolvesSignedReceipt
{
    /**
     * Resolve public, local, or temporarily signed private receipt URL.
     */
    public function getReceiptUrlAttribute(): ?string
    {
        return SupabaseStorage::resolveReceiptUrl($this->attributes['payment_receipt'] ?? null);
    }

    /**
     * Ensure JSON payloads return the resolved URL in both receipt_url and payment_receipt
     * without mutating the private reference persisted in PostgreSQL.
     */
    public function toArray(): array
    {
        $array = parent::toArray();
        $raw = $this->attributes['payment_receipt'] ?? null;

        if (array_key_exists('payment_receipt', $array) && SupabaseStorage::isPrivateRef($raw)) {
            $array['payment_receipt'] = $array['receipt_url'] ?? $this->receipt_url;
        }

        return $array;
    }
}
