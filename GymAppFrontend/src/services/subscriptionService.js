import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from './api';
import { Platform } from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';

// Helper para obtener el token
const getToken = async () => {
    try {
        // IMPORTANTE: Usar 'token' para coincidir con AuthContext
        const token = await AsyncStorage.getItem('token');
        return token;
    } catch (error) {
        console.error('Error getting token:', error);
        return null;
    }
};

// Helper para crear headers con autenticación
const getAuthHeaders = async () => {
    const token = await getToken();
    return {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
    };
};



export const SubscriptionAPI = {
    /**
     * Obtener suscripción actual del usuario
     */
    async getMySubscription() {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.get(`${API_URL}/subscription/my`, { headers });
            return { success: true, data: response.data };
        } catch (error) {
            console.error('Error getting subscription:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data?.message || 'Error al obtener suscripción'
            };
        }
    },

    /**
     * Obtener historial completo de suscripciones del usuario
     */
    async getSubscriptionHistory() {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.get(`${API_URL}/subscription/history`, { headers });
            return { success: true, data: response.data };
        } catch (error) {
            console.error('Error getting subscription history:', error.response?.data || error.message);
            return { success: false, data: [], error: error.response?.data?.message || 'Error al obtener historial' };
        }
    },

    /**
     * Crear nueva suscripción
     */
    async createSubscription(planId, paymentMethod = 'transfer', billingData = null) {
        try {
            console.log('[SubscriptionAPI] Creating subscription...', {
                planId,
                paymentMethod,
            });

            const token = await getToken();
            const headers = await getAuthHeaders();

            const payload = {
                subscription_plan_id: planId,
                payment_method: paymentMethod,
            };

            if (billingData) {
                payload.billing_name = billingData.billing_name;
                payload.billing_email = billingData.billing_email;
                payload.billing_phone = billingData.billing_phone;
                payload.billing_address = billingData.billing_address;
            }

            console.log('[SubscriptionAPI] Payload:', payload);
            console.log('[SubscriptionAPI] Making request to:', `${API_URL}/subscription/subscribe`);

            const response = await axios.post(
                `${API_URL}/subscription/subscribe`,
                payload,
                { headers }
            );

            console.log('[SubscriptionAPI] Response:', response.data);

            return {
                success: true,
                data: response.data.subscription,
                message: response.data.message
            };
        } catch (error) {
            console.error('[SubscriptionAPI] Error creating subscription:', {
                status: error.response?.status,
                data: error.response?.data,
                message: error.message
            });
            return {
                success: false,
                error: error.response?.data?.message || 'Error al crear suscripción',
                errors: error.response?.data?.errors
            };
        }
    },

    /**
     * Subir comprobante de pago
     */
    async uploadReceipt(subscriptionId, imageAsset) {
        try {
            const token = await getToken();

            if (!token) {
                return {
                    success: false,
                    error: 'No hay token de autenticación'
                };
            }

            const imageUri = typeof imageAsset === 'string' ? imageAsset : imageAsset?.uri;
            if (!imageUri) {
                throw new Error('No se seleccionó una imagen');
            }

            console.log('Uploading receipt:', {
                subscriptionId,
                imageUri,
                hasToken: !!token
            });

            // Crear FormData para subir imagen
            const formData = new FormData();

            if (Platform.OS === 'web') {
                let optimizedUri = imageUri;
                try {
                    const manipResult = await ImageManipulator.manipulateAsync(
                        imageUri,
                        [{ resize: { width: 1400 } }],
                        { compress: 0.85, format: ImageManipulator.SaveFormat?.JPEG || 'jpeg' }
                    );
                    if (manipResult && manipResult.uri) {
                        optimizedUri = manipResult.uri;
                    }
                } catch (manipError) {
                    console.warn('ImageManipulator web warning, usando URI original:', manipError);
                }
                const cleanUri = optimizedUri.split('?')[0];
                const rawExt = cleanUri.split('.').pop().toLowerCase();
                const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(rawExt) ? rawExt : 'jpg';
                const mimeType = validExt === 'png' ? 'image/png' : 'image/jpeg';
                // En web, convertimos la URI a Blob y luego a File
                const res = await fetch(optimizedUri);
                if (!res.ok) {
                    throw new Error(`No se pudo leer la imagen seleccionada (${res.status})`);
                }
                const blob = await res.blob();
                const fileObj = typeof File !== 'undefined'
                    ? new File([blob], `receipt_${Date.now()}.${validExt}`, { type: mimeType })
                    : blob;
                formData.append('receipt', fileObj);
            } else {
                const width = Number(imageAsset?.width);
                const height = Number(imageAsset?.height);
                const maxDimension = 1600;
                const resize = width > 0 && height > 0
                    ? (width >= height
                        ? { width: Math.min(width, maxDimension) }
                        : { height: Math.min(height, maxDimension) })
                    : { width: maxDimension };
                const optimizedImage = await ImageManipulator.manipulateAsync(
                    imageUri,
                    [{ resize }],
                    { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG }
                );
                formData.append('receipt', {
                    uri: optimizedImage.uri,
                    type: 'image/jpeg',
                    name: `receipt_${Date.now()}.jpg`
                });
            }

            console.log('FormData prepared, making request to API...');

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 120000);
            let response;
            let responseData;

            try {
                response = await fetch(
                    `${API_URL}/subscription/${subscriptionId}/upload-receipt`,
                    {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Accept': 'application/json'
                        },
                        body: formData,
                        signal: controller.signal,
                    }
                );
                responseData = await response.json().catch(() => null);
            } finally {
                clearTimeout(timeoutId);
            }

            if (!response.ok) {
                const message = responseData?.message
                    || responseData?.errors?.receipt?.[0]
                    || `Error HTTP ${response.status}`;
                console.error('Receipt upload rejected:', {
                    status: response.status,
                    data: responseData
                });
                throw new Error(message);
            }

            console.log('Upload successful:', responseData);

            return {
                success: true,
                data: responseData?.subscription,
                message: responseData?.message
            };
        } catch (error) {
            console.error('Error uploading receipt:', {
                message: error.message
            });

            return {
                success: false,
                error: error.name === 'AbortError'
                    ? 'La carga tardó demasiado. Verifica tu conexión e inténtalo nuevamente.'
                    : error.message
                    || 'Error al subir comprobante'
            };
        }
    }
};


export const SubscriptionPlanAPI = {
    /**
     * Obtener todos los planes disponibles
     */
    async getPlans() {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.get(`${API_URL}/subscription/plans`, { headers });
            return { success: true, data: response.data };
        } catch (error) {
            console.error('Error getting plans:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data?.message || 'Error al obtener planes'
            };
        }
    }
};
