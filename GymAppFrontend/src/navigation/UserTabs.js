import { API_URL } from '../services/api';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity, View, Text, Platform } from 'react-native';
import HomeScreen from '../screens/user/HomeScreen';
import CategoriesScreen from '../screens/user/CategoriesScreen';
import SubscriptionScreen from '../screens/user/SubscriptionScreen';
import ProfileScreen from '../screens/user/ProfileScreen';
import MyPurchasesScreen from '../screens/user/MyPurchasesScreen';
import ProductDetailScreen from '../screens/user/ProductDetailScreen';
import { Image as ExpoImage } from 'expo-image';
import { useTheme } from '../context/ThemeContext';
import { useCart } from '../context/CartContext';
import { RoleGuard } from '../components/RoleGuard';
import { useAuth } from '../context/AuthContext';
import { useResponsive } from '../hooks/useResponsive';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useEffect, useState } from 'react';
import { useNotifications } from '../context/NotificationContext';
import NotificationsModal from '../components/NotificationsModal';

const Tab = createBottomTabNavigator();
const USER_ALLOWED_ROLES = ['user', 'admin'];

export default function UserTabs() {
  const { theme } = useTheme();
  const { totalItems } = useCart();
  const { user, avatarPreview } = useAuth();
  const { unreadCount, fetchNotifications } = useNotifications();
  const { width, isSmallScreen } = useResponsive();
  const { top: safeAreaTop } = useSafeAreaInsets();
  const [avatarFailedUri, setAvatarFailedUri] = useState(null);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  
  const tabHorizontalInset = isSmallScreen ? 8 : 16;
  const tabWidth = Math.max(320, width - (tabHorizontalInset * 2));
  const translateXOffset = -tabWidth / 2;
  
  // Lógica para mostrar la foto de perfil
  const BASE_URL = API_URL.replace('/api', '');

  const profilePhotoUri = (() => {
    if (avatarPreview) return avatarPreview;

    let photoUrl = user?.profile_photo_url || user?.profile_photo;
    if (!photoUrl) return null;

    if (photoUrl.match(/^http:\/\/(192\.168\.\d+\.\d+|localhost|127\.0\.0\.1):\d+/)) {
      const pathPart = photoUrl.split('/storage/')[1];
      if (pathPart) {
        photoUrl = `${BASE_URL}/storage/${pathPart}`;
      }
    } else if (!photoUrl.startsWith('http') && !photoUrl.startsWith('file:') && !photoUrl.startsWith('blob:') && !photoUrl.startsWith('data:')) {
      photoUrl = `${BASE_URL}/storage/${photoUrl}`;
    }

    return photoUrl;
  })();

  useEffect(() => {
    setAvatarFailedUri(null);
  }, [profilePhotoUri]);

  return (
    <RoleGuard requiredRole={USER_ALLOWED_ROLES}>
      <Tab.Navigator
        screenOptions={({ navigation }) => ({
          headerShown: true,
          headerStyle: {
            ...(isSmallScreen
              ? { height: safeAreaTop + (Platform.OS === 'ios' ? 40 : 52) }
              : {}),
            backgroundColor: theme.colors.surface,
            borderBottomColor: theme.colors.border,
            borderBottomWidth: 1,
            elevation: 0
          },
          headerTintColor: theme.colors.text,
          headerTitleStyle: {
            fontWeight: '700',
            fontSize: 17
          },
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 6 }}>
              <TouchableOpacity
                style={{ padding: 9, position: 'relative' }}
                onPress={() => {
                  setNotificationsVisible(true);
                  fetchNotifications();
                }}
              >
                <Ionicons name="notifications-outline" size={26} color={theme.colors.text} />
                {unreadCount > 0 && (
                  <View style={{
                    position: 'absolute', top: 0, right: 0,
                    backgroundColor: '#EF4444', borderRadius: 9,
                    minWidth: 18, height: 18, alignItems: 'center',
                    justifyContent: 'center', paddingHorizontal: 4,
                  }}>
                    <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={{ padding: 9, position: 'relative' }}
                onPress={() => navigation.navigate('Cart')}
              >
                <Ionicons name="cart-outline" size={26} color={theme.colors.text} />
                {totalItems > 0 && (
                  <View style={{
                    position: 'absolute', top: -2, right: -2,
                    backgroundColor: '#EF4444', borderRadius: 9,
                    minWidth: 18, height: 18,
                    alignItems: 'center', justifyContent: 'center',
                    paddingHorizontal: 4,
                  }}>
                    <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>
                      {totalItems > 99 ? '99+' : totalItems}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          ),
          tabBarStyle: {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderRadius: 30,
            height: 62,
            paddingBottom: 8,
            position: 'absolute',
            bottom: 20,
            left: '50%',
            transform: [{ translateX: translateXOffset }],
            width: tabWidth,
            overflow: 'visible',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.08,
            shadowRadius: 10,
            elevation: 4
          },
          tabBarActiveTintColor: theme.colors.orange,
          tabBarInactiveTintColor: '#9CA3AF',
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
          tabBarIconStyle: { marginTop: 6 }
        })}
      >
          <Tab.Screen
            name="Inicio"
            component={HomeScreen}
            options={{
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="home-outline" size={size} color={color} />
              ),
              title: 'Inicio',
              headerTitle: () => (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <ExpoImage
                    source={require('../../assets/images/gigafit-gym-logo.png')}
                    style={{ width: 36, height: 36, borderRadius: 8 }}
                    contentFit="contain"
                  />
                  <Text style={{ fontWeight: '800', fontSize: 17, color: theme.colors.text }}>
                    Inicio
                  </Text>
                </View>
              ),
            }}
          />
          <Tab.Screen
            name="Categorías"
            component={CategoriesScreen}
            options={{
              tabBarButton: () => null,
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="grid-outline" size={size} color={color} />
              ),
              title: 'Categorías',
            }}
          />
          <Tab.Screen
            name="ProductDetail"
            component={ProductDetailScreen}
            options={{
              tabBarButton: () => null,
              headerShown: false,
              title: 'Detalle del Producto',
            }}
          />
          <Tab.Screen
            name="Suscripción"
            component={SubscriptionScreen}
            options={{
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="card-outline" size={size} color={color} />
              ),
              title: 'Suscripción',
            }}
          />
          {user && (
            <Tab.Screen
              name="Mis Compras"
              component={MyPurchasesScreen}
              options={{
                tabBarIcon: ({ color, size }) => (
                  <Ionicons name="bag-handle-outline" size={size} color={color} />
                ),
                title: 'Mis Compras',
              }}
            />
          )}
        <Tab.Screen
          name="Perfil"
          component={ProfileScreen}
          options={{
            tabBarIcon: ({ color, size, focused }) => {
              if (!profilePhotoUri || profilePhotoUri === avatarFailedUri) {
                return <Ionicons name="person-outline" size={size} color={color} />;
              }

              return (
                <View
                  style={{
                    width: size + 4,
                    height: size + 4,
                    borderRadius: (size + 4) / 2,
                    overflow: 'hidden',
                    borderWidth: focused ? 2 : 1,
                    borderColor: focused ? color : theme.colors.border,
                  }}
                >
                  <ExpoImage
                    source={{ uri: profilePhotoUri }}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="cover"
                    priority="high"
                    cachePolicy="memory-disk"
                    transition={0}
                    onError={() => setAvatarFailedUri(profilePhotoUri)}
                  />
                </View>
              );
            },
            title: 'Perfil',
          }}
        />
      </Tab.Navigator>
      <NotificationsModal
        visible={notificationsVisible}
        onClose={() => setNotificationsVisible(false)}
      />
    </RoleGuard>
  );
}
