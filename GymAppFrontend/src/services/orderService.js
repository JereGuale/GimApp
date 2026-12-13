import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImageManipulator from 'expo-image-manipulator';
import { API_URL } from './api';

import { Platform } from 'react-native';

// Helper para obtener el token
const getToken = async () => {
    try {
        const token = await AsyncStorage.getItem('token');
        return token;
    } catch (error) {
        console.error('Error getting token:', error);
        return null;
    }
};

export const OrderAPI = {
    /**
     * Crear nuevo pedido de productos
     */
    async createOrder(items, paymentMethod = 'transfer', notes = '', billingData = null) {
        try {
            const token = await getToken();
            if (!token) {
                return { success: false, error: 'No hay token de autenticación' };
            }

            console.log('[OrderAPI] Creating order...', {
                itemCount: items.length,
                paymentMethod,
            });

            const bodyData = {
                items: items.map(item => ({
                    product_id: item.product.id,
                    quantity: item.quantity,
                    selected_option: item.product.selectedOption || null
                })),
                payment_method: paymentMethod,
                notes,
            };

            if (billingData) {
                bodyData.billing_name = billingData.billing_name;
                bodyData.billing_email = billingData.billing_email;
                bodyData.billing_phone = billingData.billing_phone;
                bodyData.billing_address = billingData.billing_address;
                bodyData.shipping_method = billingData.shipping_method;
            }

            const response = await fetch(`${API_URL}/orders`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify(bodyData),
            });

            const data = await response.json();

            if (!response.ok) {
                console.error('[OrderAPI] Error creating order:', data);
                return {
                    success: false,
                    error: data.message || (data.errors ? Object.values(data.errors).flat().join(', ') : 'Error al crear pedido'),
                };
            }

            console.log('[OrderAPI] Order created:', data);
            return {
                success: true,
                data: data.order,
                message: data.message,
            };
        } catch (error) {
            console.error('[OrderAPI] Exception:', error);
            return {
                success: false,
                error: error.message || 'Error de conexión al crear pedido',
            };
        }
    },

    /**
     * Subir comprobante de pago para un pedido
     */
    async uploadReceipt(orderId, imageUri) {
        try {
            const token = await getToken();
            if (!token) {
                return { success: false, error: 'No hay token de autenticación' };
            }

            console.log('[OrderAPI] Uploading receipt for order:', orderId, 'URI:', imageUri);

            let optimizedUri = imageUri;
            try {
                const manipResult = await ImageManipulator.manipulateAsync(
                    imageUri,
                    [{ resize: { width: 1400 } }],
                    { compress: 0.82, format: ImageManipulator.SaveFormat?.JPEG || 'jpeg' }
                );
                if (manipResult && manipResult.uri) {
                    optimizedUri = manipResult.uri;
                }
            } catch (manipError) {
                console.warn('[OrderAPI] ImageManipulator warning, usando URI original:', manipError);
            }

            const formData = new FormData();
            const cleanUri = optimizedUri.split('?')[0];
            const rawExt = cleanUri.split('.').pop().toLowerCase();
            const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(rawExt) ? rawExt : 'jpg';
            const mimeType = validExt === 'png' ? 'image/png' : 'image/jpeg';

            if (Platform.OS === 'web') {
                const res = await fetch(optimizedUri);
                const blob = await res.blob();
                const fileObj = typeof File !== 'undefined'
                    ? new File([blob], `order_receipt_${Date.now()}.${validExt}`, { type: mimeType })
                    : blob;
                formData.append('receipt', fileObj);
            } else {
                formData.append('receipt', {
                    uri: optimizedUri,
                    type: mimeType,
                    name: `order_receipt_${Date.now()}.${validExt}`,
                });
            }

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 120000);
            let response;
            let data;
            try {
                response = await fetch(
                    `${API_URL}/orders/${orderId}/upload-receipt`,
                    {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Accept': 'application/json',
                        },
                        body: formData,
                        signal: controller.signal,
                    }
                );
                data = await response.json().catch(() => null);
            } finally {
                clearTimeout(timeoutId);
            }

            if (!response.ok) {
                console.error('[OrderAPI] Upload error:', data);
                return {
                    success: false,
                    error: data?.message || data?.errors?.receipt?.[0] || `Error HTTP ${response.status}`,
                };
            }

            console.log('[OrderAPI] Receipt uploaded:', data);
            return {
                success: true,
                data: data?.order,
                message: data?.message,
            };
        } catch (error) {
            console.error('[OrderAPI] Upload exception:', error);
            return {
                success: false,
                error: error.message || 'Error al subir comprobante',
            };
        }
    },

    /**
     * Obtener mis pedidos
     */
    async getMyOrders() {
        try {
            const token = await getToken();
            if (!token) {
                return { success: false, error: 'No autenticado', data: [] };
            }

            const response = await fetch(`${API_URL}/orders/my`, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json',
                },
            });

            const data = await response.json();

            if (!response.ok) {
                return { success: false, error: data.message || 'Error al obtener pedidos', data: [] };
            }

            return { success: true, data };
        } catch (error) {
            console.error('[OrderAPI] getMyOrders error:', error);
            return { success: false, error: error.message, data: [] };
        }
    },
};
