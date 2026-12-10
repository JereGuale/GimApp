import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef();

let pendingNotificationData = null;

function resolveTargetScreen(data) {
  const type = data?.type || '';
  if (type.startsWith('order_')) {
    return 'Mis Compras';
  }
  if (type.startsWith('subscription_')) {
    return 'Suscripción';
  }
  return 'Inicio';
}

export function navigateFromNotification(data) {
  if (!data) return;

  if (!navigationRef.isReady()) {
    pendingNotificationData = data;
    return;
  }

  pendingNotificationData = null;
  const screen = resolveTargetScreen(data);
  try {
    navigationRef.navigate('UserTabs', { screen });
  } catch (error) {
    console.warn('[Navigation] Could not navigate from notification:', error);
  }
}

export function flushPendingNotificationNavigation() {
  if (pendingNotificationData && navigationRef.isReady()) {
    const data = pendingNotificationData;
    pendingNotificationData = null;
    navigateFromNotification(data);
  }
}
