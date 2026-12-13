<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\SupabaseStorage;
use Illuminate\Http\Request;

class ReceiptController extends Controller
{
    /**
     * Serve a private payment receipt only when the temporary HMAC signature is valid.
     */
    public function show(Request $request)
    {
        if (!$request->hasValidSignature()) {
            return response()->json([
                'message' => 'Enlace de comprobante inválido o expirado',
            ], 403);
        }

        $path = ltrim((string) $request->query('path', ''), '/');
        if (!SupabaseStorage::isSafeReceiptPath($path)) {
            return response()->json([
                'message' => 'Ruta de comprobante no autorizada',
            ], 403);
        }

        $file = (new SupabaseStorage())->downloadPrivate($path);
        if ($file === null) {
            return response()->json([
                'message' => 'Comprobante no encontrado',
            ], 404);
        }

        return response($file['body'], 200, [
            'Content-Type' => $file['content_type'],
            'Cache-Control' => 'private, max-age=300',
        ]);
    }
}
