import { NavigationContainer } from '@react-navigation/native';
import RootNavigator from './src/navigation/RootNavigator';
import { navigationRef, flushPendingNotificationNavigation } from './src/navigation/navigationRef';
import { DarkTheme } from './src/theme/darkTheme';
import { ThemeProvider } from './src/context/ThemeContext';
import { AuthProvider } from './src/context/AuthContext';
import { CartProvider } from './src/context/CartContext';
import { NotificationProvider } from './src/context/NotificationContext';
import { Appearance, Platform, View } from 'react-native';
import AppErrorBoundary from './src/components/AppErrorBoundary';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const styleId = 'rn-web-input-cleaner';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      input, textarea {
        outline: none !important;
        outline-width: 0 !important;
        outline-style: none !important;
        -webkit-tap-highlight-color: transparent;
      }
      input:focus, textarea:focus {
        outline: none !important;
      }
    `;
    document.head.appendChild(style);
  }
  if (!document.getElementById('pwa-manifest-link')) {
    const manifestLink = document.createElement('link');
    manifestLink.id = 'pwa-manifest-link';
    manifestLink.rel = 'manifest';
    manifestLink.href = '/manifest.json';
    document.head.appendChild(manifestLink);

    const appleIcon = document.createElement('link');
    appleIcon.rel = 'apple-touch-icon';
    appleIcon.href = '/apple-touch-icon.png';
    document.head.appendChild(appleIcon);
  }
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

export default function App() {
  const rootBg = Appearance.getColorScheme() === 'dark' ? '#121212' : '#FFFFFF';
  return (
    <View style={{ flex: 1, backgroundColor: rootBg }}>
      <AppErrorBoundary>
        <AuthProvider>
          <ThemeProvider>
            <CartProvider>
              <NotificationProvider>
                <NavigationContainer
                  ref={navigationRef}
                  onReady={flushPendingNotificationNavigation}
                  theme={DarkTheme}
                >
                  <RootNavigator />
                </NavigationContainer>
              </NotificationProvider>
            </CartProvider>
          </ThemeProvider>
        </AuthProvider>
      </AppErrorBoundary>
    </View>
  );
}
