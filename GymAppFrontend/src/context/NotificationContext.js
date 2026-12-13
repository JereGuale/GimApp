import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { NotificationAPI } from '../services/notificationService';
import { useAuth } from './AuthContext';
import { navigateFromNotification } from '../navigation/navigationRef';

const LOCAL_NOTIFICATION_CHANNEL_ID = 'gigafit-alerts';
export const EXPO_PUSH_TOKEN_STORAGE_KEY = '@expo_push_token';

if (Platform.OS !== 'web') {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: true,
        }),
    });
}

const NotificationContext = createContext();

export function NotificationProvider({ children }) {
    const { user, token } = useAuth();
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const intervalRef = useRef(null);
    const initializedRef = useRef(false);
    const seenIdsRef = useRef(new Set());
    const hasPermissionRef = useRef(false);
    const pushRegisteredRef = useRef(false);
    const handledResponseIdRef = useRef(null);
    const checkedLastResponseRef = useRef(false);
    const pendingDeleteIdsRef = useRef(new Set());
    const mutationEpochRef = useRef(0);

    const ensureLocalNotificationPermission = useCallback(async () => {
        if (Platform.OS === 'web') {
            if (typeof window === 'undefined' || !('Notification' in window)) return false;
            if (window.Notification.permission === 'granted') {
                hasPermissionRef.current = true;
                return true;
            }
            if (window.Notification.permission === 'default') {
                try {
                    const result = await window.Notification.requestPermission();
                    hasPermissionRef.current = result === 'granted';
                    return hasPermissionRef.current;
                } catch {
                    return false;
                }
            }
            return false;
        }
        try {
            if (Platform.OS === 'android') {
                await Notifications.setNotificationChannelAsync(LOCAL_NOTIFICATION_CHANNEL_ID, {
                    name: 'Alertas GigaFit Gym',
                    importance: Notifications.AndroidImportance.MAX,
                    vibrationPattern: [0, 250, 250, 250],
                    lightColor: '#F97316',
                });
            }
            const { status: existingStatus } = await Notifications.getPermissionsAsync();
            let finalStatus = existingStatus;
            if (existingStatus !== 'granted') {
                const { status } = await Notifications.requestPermissionsAsync();
                finalStatus = status;
            }
            hasPermissionRef.current = finalStatus === 'granted';
            return hasPermissionRef.current;
        } catch (error) {
            console.warn('[Notifications] Could not configure local notifications:', error);
            return false;
        }
    }, []);

    const registerPushToken = useCallback(async () => {
        if (!user || !token) return;
        const granted = await ensureLocalNotificationPermission();
        if (!granted || Platform.OS === 'web') return;

        try {
            const projectId =
                Constants.expoConfig?.extra?.eas?.projectId ??
                Constants.easConfig?.projectId;

            if (!projectId) {
                console.warn('[Notifications] Missing EAS projectId in app.json');
                return;
            }

            const pushTokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
            const expoPushToken = pushTokenResponse?.data;
            if (!expoPushToken) return;

            await AsyncStorage.setItem(EXPO_PUSH_TOKEN_STORAGE_KEY, expoPushToken);
            const res = await NotificationAPI.registerDeviceToken(expoPushToken, Platform.OS, token);
            if (res.success) {
                pushRegisteredRef.current = true;
            }
        } catch (error) {
            console.warn('[Notifications] Could not register Expo push token:', error);
        }
    }, [user, token, ensureLocalNotificationPermission]);

    const presentLocalNotifications = useCallback(async (items) => {
        if (!items || items.length === 0) return;
        if (Platform.OS === 'web') {
            if (typeof window === 'undefined' || !('Notification' in window)) return;
            if (window.Notification.permission !== 'granted') return;
            for (const item of items) {
                try {
                    const browserNotification = new window.Notification(item.title || 'GigaFit Gym', {
                        body: item.message || 'Tienes una nueva notificación.',
                        icon: '/icon-192.png',
                        tag: `gigafit-${item.id}`,
                    });
                    browserNotification.onclick = () => {
                        window.focus();
                        navigateFromNotification({
                            notificationId: item.id,
                            type: item.type,
                            ...(item.data || {}),
                        });
                        browserNotification.close();
                    };
                } catch {
                    // Ignore browser notification errors
                }
            }
            return;
        }
        const granted = hasPermissionRef.current || (await ensureLocalNotificationPermission());
        if (!granted) return;

        for (const item of items) {
            try {
                await Notifications.scheduleNotificationAsync({
                    content: {
                        title: item.title || 'GigaFit Gym',
                        body: item.message || 'Tienes una nueva notificación.',
                        data: {
                            notificationId: item.id,
                            type: item.type,
                            ...(item.data || {}),
                        },
                        sound: 'default',
                    },
                    trigger: Platform.OS === 'android'
                        ? { channelId: LOCAL_NOTIFICATION_CHANNEL_ID }
                        : null,
                });
            } catch (error) {
                console.warn('[Notifications] Error presenting local alert:', error);
            }
        }
    }, [ensureLocalNotificationPermission]);

    const fetchUnreadCount = useCallback(async () => {
        if (!user || !token) return;
        const result = await NotificationAPI.getUnreadCount(token);
        if (result.success) {
            setUnreadCount(result.count);
        }
    }, [user, token]);

    const fetchNotifications = useCallback(async (silent = false) => {
        if (!user || !token) return;
        const requestEpoch = mutationEpochRef.current;
        if (!silent) setLoading(true);
        try {
            const result = await NotificationAPI.getNotifications(token);
            if (result.success) {
                if (requestEpoch !== mutationEpochRef.current) {
                    return;
                }
                const rawList = Array.isArray(result.data) ? result.data : [];
                const list = rawList.filter(n => !pendingDeleteIdsRef.current.has(n.id));
                setNotifications(list);
                // Update unread count from data
                const unread = list.filter(n => !n.read_at).length;
                setUnreadCount(unread);

                if (!initializedRef.current) {
                    list.forEach(n => seenIdsRef.current.add(n.id));
                    initializedRef.current = true;
                } else {
                    const newlyArrived = list.filter(
                        n => !n.read_at && !seenIdsRef.current.has(n.id)
                    );
                    list.forEach(n => seenIdsRef.current.add(n.id));
                    if (newlyArrived.length > 0 && !pushRegisteredRef.current) {
                        presentLocalNotifications(newlyArrived);
                    }
                }
            }
        } finally {
            if (!silent) setLoading(false);
        }
    }, [user, token, presentLocalNotifications]);

    const markAsRead = useCallback(async (notificationId) => {
        const result = await NotificationAPI.markAsRead(notificationId);
        if (result.success) {
            setNotifications(prev =>
                prev.map(n => n.id === notificationId ? { ...n, read_at: new Date().toISOString() } : n)
            );
            setUnreadCount(prev => Math.max(0, prev - 1));
        }
        return result;
    }, []);

    const markAllAsRead = useCallback(async () => {
        const result = await NotificationAPI.markAllAsRead();
        if (result.success) {
            setNotifications(prev =>
                prev.map(n => ({ ...n, read_at: n.read_at || new Date().toISOString() }))
            );
            setUnreadCount(0);
        }
        return result;
    }, []);

    const deleteNotification = useCallback(async (notificationId) => {
        mutationEpochRef.current += 1;
        pendingDeleteIdsRef.current.add(notificationId);

        let previous = [];
        setNotifications(prev => {
            previous = prev;
            const next = prev.filter(n => n.id !== notificationId);
            setUnreadCount(next.filter(n => !n.read_at).length);
            return next;
        });

        try {
            const result = await NotificationAPI.deleteNotification(notificationId);
            if (!result.success) {
                setNotifications(previous);
                setUnreadCount(previous.filter(n => !n.read_at).length);
            }
            return result;
        } finally {
            pendingDeleteIdsRef.current.delete(notificationId);
        }
    }, []);

    const deleteBulkNotifications = useCallback(async (ids = []) => {
        if (!Array.isArray(ids) || ids.length === 0) return { success: true };
        const idSet = new Set(ids);
        mutationEpochRef.current += 1;
        ids.forEach(id => pendingDeleteIdsRef.current.add(id));

        let previous = [];
        setNotifications(prev => {
            previous = prev;
            const next = prev.filter(n => !idSet.has(n.id));
            setUnreadCount(next.filter(n => !n.read_at).length);
            return next;
        });

        try {
            const result = await NotificationAPI.deleteBulkNotifications(ids);
            if (!result.success) {
                setNotifications(previous);
                setUnreadCount(previous.filter(n => !n.read_at).length);
            }
            return result;
        } finally {
            ids.forEach(id => pendingDeleteIdsRef.current.delete(id));
        }
    }, []);

    const handleNotificationResponse = useCallback((response) => {
        if (!response) return;
        const identifier = response.notification?.request?.identifier;
        if (identifier && handledResponseIdRef.current === identifier) return;
        if (identifier) handledResponseIdRef.current = identifier;

        const data = response.notification?.request?.content?.data;
        if (!data) return;

        if (data.notificationId) {
            markAsRead(data.notificationId);
        }
        navigateFromNotification(data);
    }, [markAsRead]);

    useEffect(() => {
        initializedRef.current = false;
        seenIdsRef.current = new Set();
        pushRegisteredRef.current = false;
        if (user && token) {
            registerPushToken();
        }
    }, [user?.id, token, registerPushToken]);

    useEffect(() => {
        if (Platform.OS === 'web') return undefined;

        const receivedSub = Notifications.addNotificationReceivedListener(() => {
            fetchNotifications(true);
        });
        const responseSub = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);

        if (!checkedLastResponseRef.current) {
            checkedLastResponseRef.current = true;
            Notifications.getLastNotificationResponseAsync()
                .then((lastResponse) => {
                    if (lastResponse) {
                        handleNotificationResponse(lastResponse);
                    }
                })
                .catch(() => {});
        }

        return () => {
            receivedSub.remove();
            responseSub.remove();
        };
    }, [fetchNotifications, handleNotificationResponse]);

    useEffect(() => {
        if (!user || !token) {
            setNotifications([]);
            setUnreadCount(0);
            initializedRef.current = false;
            seenIdsRef.current = new Set();
            return undefined;
        }

        fetchNotifications(true);
        intervalRef.current = setInterval(() => fetchNotifications(true), 10000);
        const appStateSubscription = AppState.addEventListener('change', nextState => {
            if (nextState === 'active') {
                fetchNotifications(true);
            }
        });
        const supportsWindowFocusEvents =
            typeof window !== 'undefined' &&
            typeof window.addEventListener === 'function' &&
            typeof window.removeEventListener === 'function';
        const handleWindowFocus = () => fetchNotifications(true);
        if (supportsWindowFocusEvents) {
            window.addEventListener('focus', handleWindowFocus);
        }

        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }
            appStateSubscription.remove();
            if (supportsWindowFocusEvents) {
                window.removeEventListener('focus', handleWindowFocus);
            }
        };
    }, [user, token, fetchNotifications]);

    return (
        <NotificationContext.Provider value={{
            notifications,
            unreadCount,
            loading,
            fetchNotifications,
            fetchUnreadCount,
            markAsRead,
            markAllAsRead,
            deleteNotification,
            deleteBulkNotifications
        }}>
            {children}
        </NotificationContext.Provider>
    );
}

export function useNotifications() {
    const context = useContext(NotificationContext);
    if (!context) {
        throw new Error('useNotifications must be used within a NotificationProvider');
    }
    return context;
}
