import { Platform } from 'react-native';
import { API_URL } from './api';
import axios from 'axios';
import * as ImageManipulator from 'expo-image-manipulator';

import AsyncStorage from '@react-native-async-storage/async-storage';

const getToken = async () => {
    try {
        const token = await AsyncStorage.getItem('token');
        return token;
    } catch (error) {
        console.error('Error getting token:', error);
        return null;
    }
};

const getAuthHeaders = async (tokenOverride = null) => {
    const token = tokenOverride || await getToken();
    return {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
    };
};

export const NotificationAPI = {
    /**
     * Get all notifications for the authenticated user
     */
    async getNotifications(tokenOverride = null) {
        try {
            const headers = await getAuthHeaders(tokenOverride);
            const response = await axios.get(`${API_URL}/notifications`, {
                headers: { ...headers, 'Cache-Control': 'no-cache' },
                params: { _: Date.now() }
            });
            return { success: true, data: response.data };
        } catch (error) {
            console.error('Error getting notifications:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data?.message || 'Error al obtener notificaciones',
                data: []
            };
        }
    },

    /**
     * Get unread notification count
     */
    async getUnreadCount(tokenOverride = null) {
        try {
            const headers = await getAuthHeaders(tokenOverride);
            const response = await axios.get(`${API_URL}/notifications/unread-count`, {
                headers: { ...headers, 'Cache-Control': 'no-cache' },
                params: { _: Date.now() }
            });
            return { success: true, count: response.data.count };
        } catch (error) {
            console.error('Error getting unread count:', error.response?.data || error.message);
            return { success: false, count: 0 };
        }
    },

    /**
     * Mark a notification as read
     */
    async markAsRead(notificationId) {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.post(
                `${API_URL}/notifications/${notificationId}/read`,
                {},
                { headers }
            );
            return { success: true, data: response.data };
        } catch (error) {
            console.error('Error marking as read:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data?.message || 'Error al marcar como leÃ­da'
            };
        }
    },

    /**
     * Mark all notifications as read
     */
    async markAllAsRead() {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.post(
                `${API_URL}/notifications/read-all`,
                {},
                { headers }
            );
            return { success: true, data: response.data };
        } catch (error) {
            console.error('Error marking all as read:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data?.message || 'Error al marcar como leÃ­das'
            };
        }
    },
    /**
     * Delete a notification
     */
    async deleteNotification(notificationId) {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.delete(
                `${API_URL}/notifications/${notificationId}`,
                { headers }
            );
            return { success: true, data: response.data };
        } catch (error) {
            console.error('Error deleting notification:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data?.message || 'Error al eliminar notificación'
            };
        }
    },

    /**
     * Delete multiple notifications at once
     */
    async deleteBulkNotifications(ids = []) {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.delete(
                `${API_URL}/notifications`,
                { headers, data: { ids } }
            );
            return { success: true, data: response.data };
        } catch (error) {
            console.error('Error bulk deleting notifications:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data?.message || 'Error al eliminar notificaciones'
            };
        }
    },

    /**
     * Register Expo push token with the backend
     */
    async registerDeviceToken(pushToken, platform, tokenOverride = null) {
        try {
            const headers = await getAuthHeaders(tokenOverride);
            const response = await axios.post(
                `${API_URL}/device-tokens`,
                { token: pushToken, platform },
                { headers }
            );
            return { success: true, data: response.data };
        } catch (error) {
            console.warn('Error registering device token:', error.response?.data || error.message);
            return { success: false };
        }
    },

    /**
     * Remove Expo push token from the backend on logout
     */
    async unregisterDeviceToken(pushToken, tokenOverride = null) {
        try {
            const headers = await getAuthHeaders(tokenOverride);
            await axios.delete(`${API_URL}/device-tokens`, {
                headers,
                data: { token: pushToken },
            });
            return { success: true };
        } catch (error) {
            console.warn('Error unregistering device token:', error.response?.data || error.message);
            return { success: false };
        }
    }
};

export const ProfileAPI = {
    /**
     * Get user profile
     */
    async getProfile(tokenOverride = null) {
        try {
            const headers = await getAuthHeaders(tokenOverride);
            const response = await axios.get(`${API_URL}/profile`, { headers });
            return { success: true, data: response.data.user };
        } catch (error) {
            console.error('Error getting profile:', error.response?.data || error.message);
            return {
                success: false,
                error: error.response?.data?.message || 'Error al obtener perfil'
            };
        }
    },

    /**
     * Update user profile
     */
    async updateProfile(data) {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.put(`${API_URL}/profile`, data, { headers });
            if (response.data.success === false) {
                return {
                    success: false,
                    error: response.data.error || response.data.message || 'Error al actualizar perfil'
                };
            }
            return { success: true, data: response.data.user, message: response.data.message };
        } catch (error) {
            console.error('Error updating profile:', error.response?.data || error.message);
            const resData = error.response?.data;
            let errMsg = null;
            if (resData) {
                if (typeof resData.error === 'string' && resData.error.trim()) {
                    errMsg = resData.error;
                } else if (resData.errors && typeof resData.errors === 'object') {
                    const firstKey = Object.keys(resData.errors)[0];
                    if (firstKey && Array.isArray(resData.errors[firstKey])) {
                        errMsg = resData.errors[firstKey][0];
                    } else if (typeof resData.errors[firstKey] === 'string') {
                        errMsg = resData.errors[firstKey];
                    }
                } else if (typeof resData.message === 'string' && resData.message.trim()) {
                    errMsg = resData.message;
                }
            }
            return {
                success: false,
                error: errMsg || error.message || 'Error al actualizar perfil'
            };
        }
    },

    async changePassword(currentPassword, password, passwordConfirmation) {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.put(`${API_URL}/profile/password`, {
                current_password: currentPassword,
                password,
                password_confirmation: passwordConfirmation,
            }, { headers });
            return {
                success: response.data.success !== false,
                message: response.data.message,
            };
        } catch (error) {
            const data = error.response?.data;
            const firstValidationError = data?.errors
                ? Object.values(data.errors).flat()[0]
                : null;
            return {
                success: false,
                error: data?.message || firstValidationError || 'No se pudo cambiar la contraseña.',
            };
        }
    },

    /**
     * Permanently delete/anonymize user account personal data
     */
    async deleteAccount(confirmation = 'ELIMINAR') {
        try {
            const headers = await getAuthHeaders();
            const response = await axios.delete(`${API_URL}/profile`, {
                headers,
                data: { confirmation },
            });
            return {
                success: response.data.success !== false,
                message: response.data.message,
            };
        } catch (error) {
            const data = error.response?.data;
            return {
                success: false,
                error: data?.message || 'No se pudo eliminar la cuenta.',
            };
        }
    },

    /**
     * Upload profile photo
     */
    async uploadPhoto(imageUri) {
        try {
            const token = await getToken();
            if (!token) {
                return { success: false, error: 'No hay token de autenticación' };
            }

            // 1. Redimensionar y comprimir la foto (tanto en Web como en Móvil)
            // Se escala a 400x400 px con compresión JPEG 0.75 para un peso ultra ligero (~40KB - 70KB)
            let optimizedUri = imageUri;
            try {
                const manipResult = await ImageManipulator.manipulateAsync(
                    imageUri,
                    [{ resize: { width: 400, height: 400 } }],
                    { compress: 0.75, format: ImageManipulator.SaveFormat?.JPEG || 'jpeg' }
                );
                if (manipResult && manipResult.uri) {
                    optimizedUri = manipResult.uri;
                }
            } catch (manipError) {
                console.warn('ImageManipulator warning, usando URI original:', manipError);
            }

            const formData = new FormData();
            const cleanUri = optimizedUri.split('?')[0];
            const fileExtension = cleanUri.split('.').pop().toLowerCase();
            const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(fileExtension) ? fileExtension : 'jpg';
            const mimeType = validExt === 'png' ? 'image/png' : 'image/jpeg';

            if (Platform.OS === 'web') {
                const response = await fetch(optimizedUri);
                const blob = await response.blob();
                const file = new File([blob], `profile_${Date.now()}.${validExt}`, { type: mimeType });
                formData.append('photo', file);
            } else {
                // Native: use RN format with fetch() for reliable Android multipart upload
                formData.append('photo', {
                    uri: optimizedUri,
                    type: mimeType,
                    name: `profile_${Date.now()}.${validExt}`
                });
            }

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 45000);
            let response;
            let responseData;
            try {
                response = await fetch(`${API_URL}/profile/photo`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Accept': 'application/json',
                    },
                    body: formData,
                    signal: controller.signal,
                });
                responseData = await response.json().catch(() => null);
            } finally {
                clearTimeout(timeoutId);
            }

            if (!response.ok || responseData?.success === false) {
                const validationMsg = responseData?.errors?.photo?.[0];
                throw new Error(validationMsg || responseData?.message || `Error HTTP ${response.status}`);
            }

            return {
                success: true,
                data: responseData,
                message: responseData?.message
            };
        } catch (error) {
            console.error('Error uploading photo:', error.message);
            return {
                success: false,
                error: error.name === 'AbortError'
                    ? 'Tiempo de espera agotado al subir la foto.'
                    : (error.message || 'Error al subir la foto')
            };
        }
    }
};
