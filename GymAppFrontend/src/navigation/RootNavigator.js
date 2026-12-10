
import { createStackNavigator } from '@react-navigation/stack';
import { Animated, Easing, Platform, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import UserTabs from './UserTabs';
import CartScreen from '../screens/user/CartScreen';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { flushPendingNotificationNavigation } from './navigationRef';

const Stack = createStackNavigator();

if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync().catch((error) => {
    console.warn('No se pudo mantener visible el splash nativo:', error);
  });
}

export default function RootNavigator() {
  const { user, token, loading } = useAuth();
  const { theme } = useTheme();
  const nativeSplashHidden = useRef(false);
  const [minimumSplashVisible, setMinimumSplashVisible] = useState(true);
  const logoScale = useRef(new Animated.Value(1)).current;
  const splashBackgroundColor = '#FFFFFF';

  useEffect(() => {
    const timer = setTimeout(() => setMinimumSplashVisible(false), 500);
    return () => clearTimeout(timer);
  }, []);

  const isAuthenticated = !!(user && token);
  const showSplash = loading || minimumSplashVisible;

  useEffect(() => {
    if (!showSplash) {
      flushPendingNotificationNavigation();
    }
  }, [showSplash]);

  useEffect(() => {
    if (!showSplash) return undefined;

    const useNativeDriver = Platform.OS !== 'web';
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(logoScale, {
        toValue: 1.08,
        duration: 700,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver,
      }),
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 700,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver,
      }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [logoScale, showSplash]);

  const handleRootLayout = () => {
    if (Platform.OS === 'web' || nativeSplashHidden.current) return;
    nativeSplashHidden.current = true;
    SplashScreen.hide();
  };

  console.log('[RootNavigator] Rendering with auth state:', { isAuthenticated, user: user?.name || null, hasToken: !!token });

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }} onLayout={handleRootLayout}>
      {showSplash ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: splashBackgroundColor, padding: 24 }}>
          <Animated.Image
            source={require('../../assets/images/gigafit-gym-logo.png')}
            style={{ width: 150, height: 142, transform: [{ scale: logoScale }] }}
            resizeMode="contain"
          />
        </View>
      ) : (
        <Stack.Navigator
          key={isAuthenticated ? 'authenticated' : 'guest'}
          screenOptions={{ headerShown: false, cardStyle: { flex: 1 } }}
        >
          <Stack.Screen name="UserTabs" component={UserTabs} />
          <Stack.Screen
            name="Cart"
            component={CartScreen}
            options={{ presentation: 'transparentModal', animationEnabled: false }}
          />
          {!user && (
            <>
              <Stack.Screen name="Login" component={LoginScreen} />
              <Stack.Screen name="Register" component={RegisterScreen} />
              <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            </>
          )}
        </Stack.Navigator>
      )}
    </View>
  );
}
