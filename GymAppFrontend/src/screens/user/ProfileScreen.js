import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator, TextInput, Modal, Animated, Dimensions, Platform, KeyboardAvoidingView, RefreshControl, BackHandler } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ProfileAPI } from '../../services/notificationService';
import { SubscriptionAPI } from '../../services/subscriptionService';
import { OrderAPI } from '../../services/orderService';
import { useResponsive } from '../../hooks/useResponsive';
import * as ImagePicker from 'expo-image-picker';
import React, { useState, useRef, useCallback } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import AuthModal from '../../components/AuthModal';
import CustomAlertModal from '../../components/CustomAlertModal';
import ReceiptUploader from '../../components/ReceiptUploader';
import BillingModal from '../../components/BillingModal';
import OrderConfirmationModal from '../../components/OrderConfirmationModal';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL, PersistentCache } from '../../services/api';
const BASE_URL = API_URL.replace('/api', '');

const resolveStorageUrl = (path) => {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return `${BASE_URL}/storage/${path}`;
};

export default function ProfileScreen() {
  const { user, token, logout, updateUser, avatarPreview, setAvatarPreview } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute();
  const { width, isSmallScreen, isTablet, isDesktop } = useResponsive();

  const DRAWER_WIDTH = width * 0.75 > 300 ? 300 : width * 0.75;

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const editModalScrollRef = useRef(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const [authModalVisible, setAuthModalVisible] = useState(false);

  const [editName, setEditName] = useState(user?.name || '');
  const [editUsername, setEditUsername] = useState(user?.username || '');
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [editingField, setEditingField] = useState(null);
  const [passwordExpanded, setPasswordExpanded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [accountOptionsOpen, setAccountOptionsOpen] = useState(false);
  const [deleteAccountModalVisible, setDeleteAccountModalVisible] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');
  const [saving, setSaving] = useState(false);
  const [photoKey, setPhotoKey] = useState(Date.now());
  const [localPhotoUri, setLocalPhotoUri] = useState(null);
  const [photoStatus, setPhotoStatus] = useState(null);

  const [subscription, setSubscription] = useState({ data: null, loading: true });
  const [rejectedOrders, setRejectedOrders] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [dismissedRejections, setDismissedRejections] = useState([]);
  const [subscriptionHistory, setSubscriptionHistory] = useState([]);
  const [subsExpanded, setSubsExpanded] = useState(false);
  const [receiptViewerUri, setReceiptViewerUri] = useState(null);
  const [renewReceiptVisible, setRenewReceiptVisible] = useState(false);
  const [renewBillingVisible, setRenewBillingVisible] = useState(false);
  const [renewConfirmVisible, setRenewConfirmVisible] = useState(false);
  const [confirmedRenewBilling, setConfirmedRenewBilling] = useState(null);
  const [confirmModalState, setConfirmModalState] = useState({
    visible: false,
    title: '',
    message: '',
    isDestructive: false,
    type: 'warning',
    onConfirm: () => { }
  });
  const isAuthenticated = Boolean(user && token);

  // Pull-to-refresh
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setRefreshKey((k) => k + 1);
  }, []);
  // Cargar avisos descartados previamente desde AsyncStorage
  React.useEffect(() => {
    const loadDismissed = async () => {
      try {
        const saved = await AsyncStorage.getItem('@dismissed_rejections');
        if (saved) {
          setDismissedRejections(JSON.parse(saved));
        }
      } catch (e) {
        console.log('Error al cargar rejections descartados:', e);
      }
    };
    loadDismissed();
  }, []);

  const saveDismissedRejection = async (key) => {
    try {
      const updated = [...dismissedRejections, key];
      setDismissedRejections(updated);
      await AsyncStorage.setItem('@dismissed_rejections', JSON.stringify(updated));
    } catch (e) {
      console.log('Error al guardar rejection descartado:', e);
    }
  };

  // Escuchar el parámetro editProfile de la cabecera superior para abrir el modal de edición de perfil con un retraso suave
  React.useEffect(() => {
    if (route.params?.editProfile) {
      setEditName(user?.name || '');
      setEditUsername(user?.username || '');
      setEditEmail(user?.email || '');
      setEditPhone(user?.phone || '');
      setEditingField(null);
      setEditModalVisible(true);
      navigation.setParams({ editProfile: undefined });
    }
  }, [route.params?.editProfile]);

  React.useEffect(() => {
    if (route.params?.openAuth) {
      setAuthModalVisible(true);
      navigation.setParams({ openAuth: undefined });
    }
  }, [route.params?.openAuth]);

  React.useEffect(() => {
    setSubscription({ data: null, loading: true });
    setRejectedOrders([]);
    setRecentOrders([]);
    setSubscriptionHistory([]);
    setLocalPhotoUri(null);
    setEditName(user?.name || '');
    setEditUsername(user?.username || '');
    setEditEmail(user?.email || '');
    setEditPhone(user?.phone || '');
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;

      if (!isAuthenticated || !user?.id) {
        setSubscription({ data: null, loading: false });
        setRejectedOrders([]);
        setRecentOrders([]);
        setSubscriptionHistory([]);
        setRefreshing(false);
        return () => { mounted = false; };
      }

      const subKey = `my_subscription_${user.id}`;
      const ordersKey = `my_orders_${user.id}`;
      const historyKey = `subscription_history_${user.id}`;

      // 1. Hidratación instantánea desde caché por usuario (0ms)
      const hydrateCache = async () => {
        try {
          const [cachedSub, cachedOrders, cachedHistory] = await Promise.all([
            PersistentCache.get(subKey),
            PersistentCache.get(ordersKey),
            PersistentCache.get(historyKey)
          ]);
          if (!mounted) return;
          if (cachedSub?.id) {
            setSubscription({ data: cachedSub, loading: false });
          } else if (cachedSub?.none) {
            setSubscription({ data: null, loading: false });
          } else {
            setSubscription({ data: null, loading: true });
          }
          if (Array.isArray(cachedOrders)) {
            const allRejected = cachedOrders.filter(order => order.status === 'rejected');
            const validRecent = cachedOrders.filter(order => order.status !== 'rejected').slice(0, 5);
            setRejectedOrders(allRejected);
            setRecentOrders(validRecent);
          } else {
            setRejectedOrders([]);
            setRecentOrders([]);
          }
          if (Array.isArray(cachedHistory)) {
            setSubscriptionHistory(cachedHistory);
          } else {
            setSubscriptionHistory([]);
          }
        } catch (e) { }
      };
      hydrateCache();

      // 2. Sincronización en segundo plano con el servidor
      const fetchProfileData = async () => {
        const [subscriptionResult, ordersResult, historyResult] = await Promise.all([
          SubscriptionAPI.getMySubscription(),
          OrderAPI.getMyOrders(),
          SubscriptionAPI.getSubscriptionHistory(),
        ]);

        if (mounted) {
          if (subscriptionResult.success && subscriptionResult.data?.id) {
            setSubscription({ data: subscriptionResult.data, loading: false });
            PersistentCache.set(subKey, subscriptionResult.data);
          } else {
            setSubscription({ data: null, loading: false });
            PersistentCache.set(subKey, { none: true });
          }

          if (ordersResult.success && Array.isArray(ordersResult.data)) {
            const allOrders = ordersResult.data;
            PersistentCache.set(ordersKey, allOrders);
            const allRejected = allOrders.filter(order => order.status === 'rejected');
            const validRecent = allOrders.filter(order => order.status !== 'rejected').slice(0, 5);
            setRejectedOrders(allRejected);
            setRecentOrders(validRecent);

            // Prefetch comprobantes de compras en caché
            allOrders
              .map(ord => resolveStorageUrl(ord.receipt_url || ord.payment_receipt))
              .filter(Boolean)
              .forEach(url => Image.prefetch(url).catch(() => { }));
          } else {
            setRejectedOrders([]);
            setRecentOrders([]);
            PersistentCache.remove(ordersKey);
          }

          if (historyResult.success && Array.isArray(historyResult.data)) {
            setSubscriptionHistory(historyResult.data);
            PersistentCache.set(historyKey, historyResult.data);

            // Prefetch comprobantes de suscripciones en caché
            historyResult.data
              .map(sub => resolveStorageUrl(sub.receipt_url || sub.payment_receipt))
              .filter(Boolean)
              .forEach(url => Image.prefetch(url).catch(() => { }));
          } else {
            setSubscriptionHistory([]);
            PersistentCache.remove(historyKey);
          }
        }
      };

      fetchProfileData()
        .catch(() => { })
        .finally(() => { if (mounted) setRefreshing(false); });
      return () => { mounted = false; };
    }, [isAuthenticated, user?.id, refreshKey])
  );

  const openDrawer = () => {
    setAccountOptionsOpen(false);
    setDrawerVisible(true);
    Animated.timing(slideAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start();
  };
  const closeDrawer = () => {
    Animated.timing(slideAnim, { toValue: -DRAWER_WIDTH, duration: 300, useNativeDriver: true }).start(() => setDrawerVisible(false));
  };

  React.useEffect(() => {
    if (Platform.OS === 'web' || !drawerVisible) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeDrawer();
      return true;
    });
    return () => subscription.remove();
  }, [drawerVisible]);

  const handleLogout = () => {
    setConfirmModalState({
      visible: true,
      title: 'Cerrar sesión',
      message: '¿Estás seguro de que deseas cerrar tu sesión?',
      showCancel: true,
      cancelText: 'Cancelar',
      confirmText: 'Sí, salir',
      isDestructive: true,
      type: 'warning',
      onConfirm: async () => {
        setConfirmModalState(prev => ({ ...prev, visible: false }));
        if (drawerVisible) closeDrawer();
        await logout();
      }
    });
  };

  const handlePickPhoto = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') return Alert.alert('Permiso necesario', 'Necesitamos acceso a tu galería');
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.6
      });
      if (!result.canceled && result.assets[0]) {
        const selectedUri = result.assets[0].uri;
        // Previsualización instantánea (0ms) en toda la aplicación
        setLocalPhotoUri(selectedUri);
        if (setAvatarPreview) setAvatarPreview(selectedUri);
        setPhotoStatus('uploading');

        // Subir en segundo plano sin interrumpir ni bloquear al usuario
        ProfileAPI.uploadPhoto(selectedUri).then((uploadResult) => {
          if (uploadResult.success) {
            setPhotoStatus('saved');
            setTimeout(() => setPhotoStatus(null), 3000);
            const newRemoteUrl = uploadResult.data.profile_photo_url || uploadResult.data.profile_photo;
            if (newRemoteUrl) {
              Image.prefetch(newRemoteUrl).catch(() => { });
            }
            if (updateUser) {
              const cleanUser = { ...user };
              delete cleanUser.local_profile_photo;
              updateUser({
                ...cleanUser,
                profile_photo: uploadResult.data.profile_photo,
                profile_photo_url: newRemoteUrl
              });
            }
          } else {
            setPhotoStatus(null);
            Alert.alert('Error', uploadResult.error || 'No se pudo subir la foto');
            setLocalPhotoUri(null);
            if (setAvatarPreview) setAvatarPreview(null);
          }
        }).catch(() => {
          setPhotoStatus(null);
        });
      }
    } catch (error) {
      Alert.alert('Error', 'No se pudo seleccionar la imagen');
      setPhotoStatus(null);
    }
  };

  const handleSaveProfile = async () => {
    if (!editPhone.trim()) {
      Alert.alert('Teléfono obligatorio', 'Agrega tu número de teléfono para continuar usando la aplicación.');
      setEditingField('phone');
      return;
    }

    const nameChanged = editName.trim() !== (user?.name || '').trim();
    const usernameChanged = editUsername.trim() !== (user?.username || '').trim();
    const phoneChanged = editPhone.trim() !== (user?.phone || '').trim();

    // Si los campos de texto no han cambiado (solo se cambió la foto o nada), cerramos al instante (0ms) sin segunda carga
    if (!nameChanged && !usernameChanged && !phoneChanged) {
      setEditModalVisible(false);
      setEditingField(null);
      return;
    }

    const performSave = async () => {
      // 1. Actualización optimista instantánea (0ms)
      if (updateUser) {
        updateUser({
          ...user,
          name: editName,
          username: editUsername,
          phone: editPhone
        });
      }
      setEditModalVisible(false);
      setEditingField(null);

      // 2. Guardar en segundo plano enviando solo lo modificado
      try {
        const payload = {};
        if (nameChanged) payload.name = editName.trim();
        if (usernameChanged) payload.username = editUsername.trim();
        if (phoneChanged) payload.phone = editPhone.trim();

        const result = await ProfileAPI.updateProfile(payload);
        if (result.success && result.data && updateUser) {
          updateUser(result.data);
        } else if (!result.success) {
          if (updateUser) updateUser(user); // Revertir en caso de error
          Alert.alert('Error', result.error || 'No se pudo actualizar los datos.');
        }
      } catch {
        if (updateUser) updateUser(user);
        Alert.alert('Error', 'Error de conexión al guardar cambios.');
      }
    };

    if (nameChanged || usernameChanged) {
      setConfirmModalState({
        visible: true,
        title: 'Confirmar cambios',
        message: 'Estás a punto de cambiar tu nombre o nombre de usuario. Una vez guardado, no podrás volver a modificarlo durante los próximos 60 días.\n\n¿Deseas guardar los cambios ahora?',
        showCancel: true,
        cancelText: 'Cancelar',
        confirmText: 'Sí, guardar',
        isDestructive: false,
        type: 'question',
        onConfirm: async () => {
          setConfirmModalState(prev => ({ ...prev, visible: false }));
          await performSave();
        }
      });
    } else {
      await performSave();
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !passwordConfirmation) {
      Alert.alert('Datos incompletos', 'Completa todos los campos de contraseña.');
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert('Contraseña inválida', 'La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== passwordConfirmation) {
      Alert.alert('Contraseñas diferentes', 'La confirmación no coincide con la nueva contraseña.');
      return;
    }

    setPasswordSaving(true);
    const result = await ProfileAPI.changePassword(currentPassword, newPassword, passwordConfirmation);
    setPasswordSaving(false);

    if (!result.success) {
      Alert.alert('No se pudo cambiar', result.error || 'Verifica tu contraseña actual.');
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setPasswordConfirmation('');
    setPasswordExpanded(false);
    Alert.alert('Contraseña actualizada', 'Tu contraseña fue cambiada correctamente.');
  };

  const profilePhotoUri = (() => {
    if (avatarPreview) return avatarPreview;
    if (localPhotoUri) return localPhotoUri;

    let photoUrl = user?.profile_photo_url || user?.profile_photo;
    if (!photoUrl) return null;

    // Si la URL es de un backend local (contiene 192.168, localhost, 127.0.0.1) 
    // y el BASE_URL actual es diferente, la reemplazamos para que cargue correctamente.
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

  const DrawerContent = () => {
    const menuLineColor = theme.colors.border;
    return (
    <View style={[styles.drawer, { backgroundColor: theme.colors.background }]}>
      <View style={styles.drawerHeader}>
        <Text style={[styles.drawerTitle, { color: theme.colors.text }]}>Menú</Text>
        <TouchableOpacity onPress={closeDrawer}><Ionicons name="close" size={28} color={theme.colors.text} /></TouchableOpacity>
      </View>
      <ScrollView
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={{ paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.drawerSection, { color: theme.colors.textSecondary }]}>MI CUENTA</Text>
        <DrawerItem icon="person-outline" label="Editar Perfil" lineColor={menuLineColor} onPress={() => {
          closeDrawer();
          setEditName(user?.name || '');
          setEditUsername(user?.username || '');
          setEditEmail(user?.email || '');
          setEditPhone(user?.phone || '');
          setEditingField(null);
          setPasswordExpanded(false);
          setEditModalVisible(true);
        }} />
        <DrawerItem icon="card-outline" label="Mi Suscripción" lineColor={menuLineColor} onPress={() => { closeDrawer(); navigation.navigate('Suscripción'); }} />
        <DrawerItem icon="cart-outline" label="Mis Compras" lineColor={menuLineColor} onPress={() => { closeDrawer(); navigation.navigate('Mis Compras'); }} />
        <Text style={[styles.drawerSection, { color: theme.colors.textSecondary, marginTop: 24, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: menuLineColor }]}>PREFERENCIAS</Text>
        <DrawerItem icon={theme.isDark ? 'sunny-outline' : 'moon-outline'} label={theme.isDark ? 'Modo Claro' : 'Modo Oscuro'} lineColor={menuLineColor} onPress={toggleTheme} />

        {user?.role !== 'admin' && user?.role !== 'super_admin' && (
          <View>
            <TouchableOpacity
              style={[styles.drawerItem, { borderBottomColor: menuLineColor }]}
              onPress={() => setAccountOptionsOpen(prev => !prev)}
            >
              <Ionicons name="shield-outline" size={22} color={theme.colors.text} style={{ width: 30 }} />
              <Text style={[styles.drawerItemText, { color: theme.colors.text, flex: 1 }]}>Opciones de la cuenta</Text>
              <Ionicons name={accountOptionsOpen ? 'chevron-up' : 'chevron-down'} size={18} color={theme.colors.textSecondary} />
            </TouchableOpacity>

            {accountOptionsOpen && (
              <View>
                <TouchableOpacity
                  style={[styles.drawerItem, { borderBottomColor: menuLineColor, paddingLeft: 28 }]}
                  onPress={() => {
                    closeDrawer();
                    setEditName(user?.name || '');
                    setEditUsername(user?.username || '');
                    setEditEmail(user?.email || '');
                    setEditPhone(user?.phone || '');
                    setEditingField(null);
                    setPasswordExpanded(true);
                    setEditModalVisible(true);
                  }}
                >
                  <Ionicons name="key-outline" size={19} color={theme.colors.text} style={{ width: 28 }} />
                  <Text style={[styles.drawerItemText, { color: theme.colors.text, fontSize: 14.5 }]}>Cambiar contraseña</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.drawerItem, { borderBottomColor: menuLineColor, paddingLeft: 28, backgroundColor: theme.isDark ? 'rgba(239,68,68,0.06)' : 'rgba(239,68,68,0.04)' }]}
                  onPress={() => {
                    closeDrawer();
                    setDeleteConfirmationText('');
                    setDeleteAccountError('');
                    setDeleteAccountModalVisible(true);
                  }}
                >
                  <Ionicons name="trash-outline" size={19} color="#EF4444" style={{ width: 28 }} />
                  <Text style={[styles.drawerItemText, { color: '#EF4444', fontSize: 14.5 }]}>Eliminar Cuenta</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        <TouchableOpacity
          style={[styles.logoutBtn, { borderTopColor: menuLineColor, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: menuLineColor }]}
          onPress={handleLogout}
        >
          <Ionicons name="log-out-outline" size={20} color="#DC2626" />
          <Text style={styles.logoutText}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
    );
  };

  const DrawerItem = ({ icon, label, onPress, lineColor }) => (
    <TouchableOpacity style={[styles.drawerItem, { borderBottomColor: lineColor || theme.colors.border }]} onPress={onPress}>
      <Ionicons name={icon} size={22} color={theme.colors.text} style={{ width: 30 }} />
      <Text style={[styles.drawerItemText, { color: theme.colors.text }]}>{label}</Text>
    </TouchableOpacity>
  );

  if (!user) {
    return (
      <View style={[styles.container, styles.guestContainer, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.guestCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={[styles.iconContainer, { backgroundColor: `${theme.colors.primary}1A` }]}>
            <Ionicons name="person-circle-outline" size={64} color={theme.colors.primary} />
          </View>
          <Text style={[styles.guestTitle, { color: theme.colors.text }]}>Mi Cuenta</Text>
          <Text style={[styles.guestSubtitle, { color: theme.colors.textSecondary || theme.colors.secondaryText }]}>
            Inicia sesión o regístrate para gestionar tu perfil, ver tu membresía activa y acceder a más funciones del gimnasio.
          </Text>
          <TouchableOpacity
            style={[styles.guestBtn, { backgroundColor: theme.colors.orange }]}
            onPress={() => setAuthModalVisible(true)}
            activeOpacity={0.85}
          >
            <Text style={styles.guestBtnText}>INGRESAR O REGISTRARSE</Text>
          </TouchableOpacity>
        </View>

        <AuthModal
          visible={authModalVisible}
          onClose={() => setAuthModalVisible(false)}
          onSuccess={() => {
            setAuthModalVisible(false);
          }}
        />
      </View>
    );
  }

  const screenBg = theme.isDark ? '#090D16' : '#FFFFFF';
  const textMain = theme.isDark ? '#F3F4F6' : '#111827';
  const textMuted = theme.isDark ? '#9CA3AF' : '#6B7280';
  const cardBg = theme.isDark ? '#111827' : '#FFFFFF';
  const cardBorder = theme.isDark ? '#1F2937' : '#E2E8F0';
  const bentoBg = theme.isDark ? '#111827' : '#F9FAFB';

  const getSubscriptionProgress = () => {
    if (!subscription.data?.ends_at) return 0;
    const end = new Date(subscription.data.ends_at).getTime();
    const start = subscription.data.starts_at ? new Date(subscription.data.starts_at).getTime() : (end - 30 * 24 * 60 * 60 * 1000);
    const now = Date.now();
    const total = end - start;
    const elapsed = now - start;
    if (total <= 0) return 0;
    const percent = Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)));
    return percent;
  };

  const getDaysRemaining = () => {
    if (!subscription.data?.ends_at) return 0;
    const end = new Date(subscription.data.ends_at).getTime();
    const now = Date.now();
    const diff = Math.ceil((end - now) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  };

  const getPlanFeatures = (plan) => {
    if (!plan) {
      return [
        'Acceso total ilimitado a todas las áreas del gimnasio',
        'Rutinas de entrenamiento personalizadas',
        'Asesoría nutricional y seguimiento básico',
        'Descuentos exclusivos en la tienda oficial'
      ];
    }

    let features = plan.features;
    if (typeof features === 'string') {
      try {
        features = JSON.parse(features);
      } catch (e) {
        features = [features];
      }
    }

    if (Array.isArray(features) && features.length > 0) {
      return features;
    }

    if (plan.description) {
      return [plan.description];
    }

    return [
      `Acceso completo incluido con tu plan ${plan.name}`,
      'Acceso libre a máquinas, peso libre y cardio',
      'Asesoría y rutinas inteligentes por IA',
      'Descuentos especiales en compras de productos'
    ];
  };

  const isStacked = isSmallScreen;
  const activeRejectedOrders = rejectedOrders.filter(o => !dismissedRejections.includes(`order_${o.id}`));
  const hasRejectedSubscription = subscription.data?.status === 'rejected' && !dismissedRejections.includes('sub');
  const hasRejectedOrder = activeRejectedOrders.length > 0;

  const handleConfirmDismissSub = () => {
    setConfirmModalState({
      visible: true,
      title: 'Descartar aviso',
      message: '¿Estás seguro de que deseas descartar este aviso de revisión de suscripción?',
      isDestructive: true,
      type: 'warning',
      onConfirm: () => {
        saveDismissedRejection('sub');
        setConfirmModalState(prev => ({ ...prev, visible: false }));
      }
    });
  };

  const handleConfirmDismissOrder = (orderId) => {
    setConfirmModalState({
      visible: true,
      title: 'Descartar aviso',
      message: '¿Estás seguro de que deseas descartar este aviso de compra rechazada?',
      isDestructive: true,
      type: 'warning',
      onConfirm: () => {
        saveDismissedRejection(`order_${orderId}`);
        setConfirmModalState(prev => ({ ...prev, visible: false }));
      }
    });
  };
  const handleStartRenewSamePlan = () => {
    const planId = subscription.data?.subscription_plan_id || subscription.data?.plan?.id;
    if (!planId) {
      navigation.navigate('Suscripción');
      return;
    }
    const hasBilling = user?.name && user?.email && user?.phone;
    if (hasBilling) {
      setConfirmedRenewBilling({
        billing_name: user.name,
        billing_email: user.email,
        billing_phone: user.phone,
      });
      setRenewReceiptVisible(true);
    } else {
      setRenewBillingVisible(true);
    }
  };

  const handleConfirmRenewBilling = async (billingData) => {
    setConfirmedRenewBilling({
      billing_name: user?.name,
      billing_email: user?.email,
      billing_phone: billingData.billing_phone,
    });
    setRenewBillingVisible(false);
    try {
      const result = await ProfileAPI.updateProfile({ billing_phone: billingData.billing_phone });
      if (result.success && updateUser) {
        updateUser({ ...user, billing_phone: billingData.billing_phone });
      }
    } catch { }
    setTimeout(() => setRenewReceiptVisible(true), 400);
  };

  const handleRenewReceiptUpload = async (imageAsset) => {
    try {
      const planId = subscription.data?.subscription_plan_id || subscription.data?.plan?.id;
      if (!planId) {
        Alert.alert('Error', 'No se encontró el plan para renovar.');
        return false;
      }
      const createResult = await SubscriptionAPI.createSubscription(
        planId,
        'transfer',
        {},
        confirmedRenewBilling
      );
      if (!createResult.success) {
        Alert.alert('Error', createResult.error || 'No se pudo iniciar la renovación.');
        return false;
      }
      const uploadResult = await SubscriptionAPI.uploadReceipt(createResult.data.id, imageAsset);
      if (uploadResult.success) {
        if (uploadResult.data) {
          setSubscription({ data: uploadResult.data, loading: false });
          if (user?.id) PersistentCache.set(`my_subscription_${user.id}`, uploadResult.data);
        }
        setRenewReceiptVisible(false);
        setRefreshKey(k => k + 1);
        setRenewConfirmVisible(true);
        return true;
      }
      Alert.alert('Error', uploadResult.error || 'No se pudo subir el comprobante.');
      return false;
    } catch {
      Alert.alert('Error', 'Ocurrió un error al enviar la renovación.');
      return false;
    }
  };

  const subscriptionBadgeColor = hasRejectedSubscription
    ? '#EF4444'
    : subscription.data?.status === 'active'
      ? '#22C55E'
      : subscription.data?.status === 'expired'
        ? '#6B7280'
        : '#F59E0B';
  const subscriptionBadgeLabel = hasRejectedSubscription
    ? 'RECHAZADA'
    : subscription.data?.status === 'active'
      ? 'ACTIVA'
      : subscription.data?.status === 'expired'
        ? 'VENCIDA'
        : 'PENDIENTE';

  return (
    <View style={[styles.container, { backgroundColor: screenBg }]}>
      {/* Drawer Overlay */}
      {drawerVisible && (
        <TouchableOpacity style={styles.drawerOverlay} activeOpacity={1} onPress={closeDrawer} />
      )}
      <Animated.View style={[styles.drawerContainer, { width: DRAWER_WIDTH, transform: [{ translateX: slideAnim }], backgroundColor: theme.colors.surface }]}>
        <DrawerContent />
      </Animated.View>

      <ScrollView
        contentContainerStyle={styles.mainContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.orange || '#FB923C']}
            tintColor={theme.colors.orange || '#FB923C'}
          />
        }
      >
        {/* Header Dashboard */}
        <View style={styles.header}>
          <TouchableOpacity onPress={openDrawer} style={[styles.menuButton, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <Ionicons name="menu-outline" size={26} color={textMain} />
          </TouchableOpacity>
        </View>

        {/* Hero Header (Apple Fitness style) */}
        <View style={styles.heroHeader}>
          <TouchableOpacity
            style={styles.headerAvatarWrapper}
            onPress={() => {
              setEditName(user?.name || '');
              setEditUsername(user?.username || '');
              setEditEmail(user?.email || '');
              setEditPhone(user?.phone || '');
              setEditingField(null);
              setEditModalVisible(true);
            }}
            activeOpacity={0.8}
          >
            {profilePhotoUri ? (
              <Image key={profilePhotoUri || 'hero-avatar'} source={{ uri: profilePhotoUri }} style={[styles.headerAvatar, { borderColor: theme.colors.orange }]} contentFit="cover" transition={200} cachePolicy="memory-disk" />
            ) : (
              <View style={[styles.headerAvatarPlaceholder, { backgroundColor: theme.isDark ? '#374151' : '#F3F4F6', borderColor: theme.colors.orange }]}>
                <Ionicons name="person" size={28} color={theme.colors.textSecondary || '#9CA3AF'} />
              </View>
            )}
            <View style={[styles.avatarEditBadge, { backgroundColor: theme.colors.orange }]}>
              <Ionicons name="pencil" size={10} color="#FFF" />
            </View>
          </TouchableOpacity>

          <View style={styles.heroTextContainer}>
            <Text style={[styles.heroGreeting, { color: textMain }]}>
              {user?.name || 'Usuario'}
            </Text>
          </View>
        </View>



        {/* Membership Platinum Section */}
        <Text style={[styles.sectionTitle, { color: textMain }]}>Membresía Activa</Text>

        {subscription.loading ? (
          <View style={[styles.loadingCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <ActivityIndicator size="large" color={theme.colors.orange} />
          </View>
        ) : !subscription.data || !['active', 'pending', 'rejected', 'expired'].includes(subscription.data.status) ? (
          <View style={[styles.noSubCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <Ionicons name="card-outline" size={48} color={textMuted} style={{ marginBottom: 16 }} />
            <Text style={[styles.noSubTitle, { color: textMain }]}>Sin membresía activa</Text>
            <Text style={[styles.noSubDesc, { color: textMuted }]}>Únete al club fitness hoy mismo y obtén acceso ilimitado a nuestras sedes, planes nutricionales y entrenadores expertos.</Text>
            <TouchableOpacity
              style={[styles.primaryActionButton, { backgroundColor: theme.colors.orange }]}
              onPress={() => navigation.navigate('Suscripción')}
            >
              <Text style={styles.primaryActionButtonText}>Ver Planes de Suscripción</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {subscription.data?.status === 'active' && getDaysRemaining() <= 7 && (
              <View style={[
                styles.expiryAlertCard,
                {
                  backgroundColor: theme.isDark ? '#2A200D' : '#FEF3C7',
                  borderColor: '#F59E0B'
                }
              ]}>
                <Ionicons name="warning" size={22} color="#D97706" style={{ marginTop: 2 }} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[styles.expiryAlertCardTitle, { color: theme.isDark ? '#FBBF24' : '#B45309' }]}>
                    Aviso de Vencimiento
                  </Text>
                  <Text style={[styles.expiryAlertCardText, { color: theme.isDark ? '#FDE68A' : '#92400E' }]}>
                    Tu membresía está próxima a vencer ({getDaysRemaining() === 0 ? 'vence hoy' : getDaysRemaining() === 1 ? 'queda 1 día' : `quedan ${getDaysRemaining()} días`}). Renueva a tiempo tu plan.
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.platinumCardOuter}>
              <LinearGradient
                colors={theme.isDark ? ['#1E293B', '#0F172A'] : ['#F9FAFB', '#F3F4F6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.platinumCard, isSmallScreen && styles.platinumCardSmall, { borderColor: cardBorder }]}
              >
                {/* Platinum Card Header */}
                <View style={styles.platinumHeader}>
                  <View style={styles.platinumPlanContainer}>
                    <Text
                      numberOfLines={2}
                      style={[styles.platinumPlanName, isSmallScreen && styles.platinumPlanNameSmall, { color: textMain }]}
                    >
                      <Text style={{ color: subscription.data.plan?.color || theme.colors.orange }}>★ </Text>
                      {subscription.data.plan?.name || 'Membresía Gym'}
                    </Text>
                  </View>
                  <View style={[
                    styles.platinumBadge,
                    { backgroundColor: subscriptionBadgeColor }
                  ]}>
                    <Text style={styles.platinumBadgeText}>
                      {subscriptionBadgeLabel}
                    </Text>
                  </View>
                </View>

                {/* Platinum Card Body Split */}
                <View style={[styles.platinumBody, isSmallScreen && styles.platinumBodySmall]}>
                  <View style={styles.platinumPriceSection}>
                    <Text style={[styles.platinumPrice, { color: textMain }]}>
                      ${subscription.data.price ? Number(subscription.data.price).toFixed(0) : '20'}
                    </Text>
                    <Text style={[styles.platinumPeriod, { color: textMuted }]}>/mes</Text>
                  </View>

                  <View style={styles.platinumDetailList}>
                    <View style={styles.platinumDetailItem}>
                      <Ionicons name="card-sharp" size={14} color={theme.colors.primary} />
                      <Text style={[styles.platinumDetailText, { color: textMuted }]}>
                        Pago: {subscription.data.payment_method === 'transfer' ? 'Transferencia' : subscription.data.payment_method === 'manual' ? 'Manual (Efectivo)' : (subscription.data.payment_method || 'Transferencia')}
                      </Text>
                    </View>
                    <View style={styles.platinumDetailItem}>
                      <Ionicons name="calendar-sharp" size={14} color={theme.colors.primary} />
                      <Text style={[styles.platinumDetailText, { color: textMuted }]}>
                        Siguiente cobro: {subscription.data.ends_at ? new Date(subscription.data.ends_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) : '—'}
                      </Text>
                    </View>
                    {hasRejectedSubscription && (
                      <View style={styles.platinumDetailItem}>
                        <Ionicons name="warning" size={14} color="#EF4444" />
                        <Text style={[styles.platinumDetailText, { color: '#EF4444' }]}>
                          Motivo: {subscription.data.rejection_reason || 'Comprobante no válido'}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Progress and Renewal Info */}
                {subscription.data.status === 'active' && (
                  <View style={styles.renewalSection}>
                    <View style={[styles.renewalBarBg, { backgroundColor: theme.isDark ? '#334155' : '#E5E7EB' }]}>
                      <View style={[styles.renewalBarFill, { width: `${getSubscriptionProgress()}%`, backgroundColor: theme.colors.primary }]} />
                    </View>
                    <Text style={[styles.renewalText, { color: getDaysRemaining() <= 7 ? '#F59E0B' : textMuted, fontWeight: '700' }]}>
                      {getDaysRemaining() === 0
                        ? '👉 Tu membresía vence hoy'
                        : getDaysRemaining() === 1
                          ? '👉 Te queda 1 día de entrenamiento'
                          : `👉 Te quedan ${getDaysRemaining()} días de entrenamiento`}
                    </Text>
                  </View>
                )}

                {/* Renovar mismo plan cuando falta 1 día o menos, o cuando ya venció */}
                {((subscription.data.status === 'active' && getDaysRemaining() <= 1) || subscription.data.status === 'expired') && (
                  <View style={[styles.platinumActions, { marginTop: 4 }]}>
                    <TouchableOpacity
                      style={[styles.platinumButtonSolid, { backgroundColor: theme.colors.orange }]}
                      onPress={handleStartRenewSamePlan}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.platinumButtonTextSolid}>Renovar mismo plan</Text>
                    </TouchableOpacity>
                    {subscription.data.status === 'expired' && (
                      <TouchableOpacity
                        style={[styles.platinumButtonOutlined, { borderColor: theme.colors.orange }]}
                        onPress={() => navigation.navigate('Suscripción')}
                      >
                        <Text style={[styles.platinumButtonTextOutlined, { color: theme.colors.orange }]}>Cambiar plan</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {/* Rejected subscriptions can go back to plans */}
                {subscription.data.status === 'rejected' && (
                  <View style={styles.platinumActions}>
                    <TouchableOpacity
                      style={[styles.platinumButtonOutlined, { borderColor: theme.colors.orange }]}
                      onPress={() => navigation.navigate('Suscripción')}
                    >
                      <Text style={[styles.platinumButtonTextOutlined, { color: theme.colors.orange }]}>Cambiar plan</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.platinumButtonSolid, { backgroundColor: theme.colors.orange }]}
                      onPress={() => navigation.navigate('Suscripción')}
                    >
                      <Text style={styles.platinumButtonTextSolid}>Administrar membresía</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </LinearGradient>
            </View>
          </>
        )}

        {/* ─── Acordeón: Historial de Membresías ─── */}
        {subscriptionHistory.length > 0 && (
          <View style={[styles.accordionCard, { backgroundColor: cardBg, borderColor: cardBorder, marginTop: 12 }]}>
            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => setSubsExpanded(v => !v)}
              activeOpacity={0.7}
            >
              <View style={styles.accordionHeaderLeft}>
                <View style={[styles.accordionIcon, { backgroundColor: theme.isDark ? '#1E1B3A' : '#EDE9FE' }]}>
                  <Ionicons name="card" size={18} color={theme.colors.orange} />
                </View>
                <View>
                  <Text style={[styles.accordionTitle, { color: textMain }]}>Historial de Membresías</Text>
                  <Text style={[styles.accordionSub, { color: textMuted }]}>{subscriptionHistory.length} membresía{subscriptionHistory.length !== 1 ? 's' : ''}</Text>
                </View>
              </View>
              <Ionicons
                name={subsExpanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={textMuted}
              />
            </TouchableOpacity>

            {subsExpanded && (
              <View style={[styles.accordionBody, { borderTopColor: cardBorder }]}>
                {subscriptionHistory.map((sub, idx) => {
                  const STATUS_SUB = {
                    active: { label: 'Activa', color: '#10B981' },
                    pending: { label: 'Pendiente', color: '#F59E0B' },
                    expired: { label: 'Vencida', color: '#6B7280' },
                    rejected: { label: 'Rechazada', color: '#EF4444' },
                  };
                  const st = STATUS_SUB[sub.status] || { label: sub.status, color: textMuted };
                  const startDate = sub.starts_at
                    ? new Date(sub.starts_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
                    : (sub.created_at ? new Date(sub.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
                  const endDate = sub.ends_at
                    ? new Date(sub.ends_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
                    : '—';

                  return (
                    <View
                      key={sub.id}
                      style={[
                        styles.subHistoryItem,
                        { borderColor: cardBorder },
                        idx < subscriptionHistory.length - 1 && { borderBottomWidth: 1, borderBottomColor: cardBorder }
                      ]}
                    >
                      <View style={styles.subHistoryLeft}>
                        <View style={[styles.subHistoryDot, { backgroundColor: st.color }]} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.purchaseName, { color: textMain }]} numberOfLines={1}>
                            {sub.plan?.name || 'Membresía Gym'}
                          </Text>
                          <Text style={[styles.purchaseDate, { color: textMuted }]}>
                            {startDate} → {endDate}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.purchaseRight}>
                        <Text style={[styles.purchasePrice, { color: textMain }]}>${Number(sub.price || 0).toFixed(2)}</Text>
                        <View style={[styles.purchaseBadge, { backgroundColor: st.color + '22' }]}>
                          <Text style={[styles.purchaseBadgeText, { color: st.color }]}>{st.label}</Text>
                        </View>
                        {(() => {
                          const receiptUrl = resolveStorageUrl(sub.receipt_url || sub.payment_receipt);
                          if (!receiptUrl) return null;
                          return (
                            <TouchableOpacity
                              style={styles.subReceiptBadge}
                              onPress={() => setReceiptViewerUri(receiptUrl)}
                              activeOpacity={0.7}
                            >
                              <Ionicons name="document-attach-outline" size={12} color="#10B981" />
                              <Text style={styles.subReceiptBadgeText}>Comprobante</Text>
                            </TouchableOpacity>
                          );
                        })()}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={[styles.editModalOverlay, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 8) }]}>
          <KeyboardAvoidingView
            behavior="padding"
            keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
            style={styles.editModalKeyboard}
          >
            <View style={[styles.editModalContent, { backgroundColor: theme.colors.surface }]}>
              <ScrollView
                ref={editModalScrollRef}
                contentContainerStyle={{ paddingBottom: 20 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              >
                <Text style={[styles.editModalTitle, { color: theme.colors.text }]}>
                  Editar Perfil
                </Text>
                <View style={styles.editPhotoSection}>
                  <TouchableOpacity onPress={handlePickPhoto} style={styles.avatarWrapper} activeOpacity={0.8}>
                    {profilePhotoUri ? (
                      <Image key={profilePhotoUri || 'modal-avatar'} source={{ uri: profilePhotoUri }} style={styles.editAvatar} contentFit="cover" transition={300} cachePolicy="memory-disk" />
                    ) : (
                      <View style={[styles.editAvatarPlaceholder, { borderColor: theme.colors.orange, backgroundColor: theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)' }]}>
                        <Ionicons name="person" size={32} color={theme.colors.text} />
                      </View>
                    )}
                    <View style={[styles.editCameraOverlay, { backgroundColor: photoStatus === 'saved' ? '#10B981' : theme.colors.orange, borderColor: theme.colors.surface }]}>
                      {photoStatus === 'saved' ? (
                        <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                      ) : (
                        <Ionicons name="camera" size={14} color="#FFFFFF" />
                      )}
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handlePickPhoto} activeOpacity={0.7} style={{ marginTop: 12 }}>
                    <Text style={[styles.changePhotoText, { color: photoStatus === 'saved' ? '#10B981' : theme.colors.orange, marginTop: 0 }]}>
                      {photoStatus === 'saved' ? '✓ Foto actualizada' : 'Cambiar foto de perfil'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.editField}>
                  <Text style={[styles.editLabel, { color: theme.colors.textSecondary }]}>Nombre</Text>
                  {editingField === 'name' ? (
                    <TextInput
                      style={[styles.editInput, { color: theme.colors.text, borderColor: theme.colors.orange, backgroundColor: theme.isDark ? '#1E293B' : '#F8FAFC' }]}
                      value={editName}
                      onChangeText={setEditName}
                      placeholder="Tu nombre"
                      placeholderTextColor={theme.colors.textSecondary}
                      autoCapitalize="words"
                      autoFocus
                    />
                  ) : (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => setEditingField('name')}
                      style={[styles.editInput, { borderColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.isDark ? '#1E293B' : '#F8FAFC' }]}
                    >
                      <Text style={{ color: theme.colors.text, fontSize: 15, flex: 1 }}>{editName || 'Tu nombre'}</Text>
                      <Ionicons name="pencil-outline" size={18} color={theme.colors.orange} />
                    </TouchableOpacity>
                  )}
                </View>
                {user?.username && (
                  <View style={styles.editField}>
                    <Text style={[styles.editLabel, { color: theme.colors.textSecondary }]}>Nombre de usuario</Text>
                    {editingField === 'username' ? (
                      <View style={[styles.editInput, { borderColor: theme.colors.orange, backgroundColor: theme.isDark ? '#1E293B' : '#F8FAFC', flexDirection: 'row', alignItems: 'center' }]}>
                        <Text style={{ color: theme.colors.orange, fontSize: 15, marginRight: 2, fontWeight: '600' }}>@</Text>
                        <TextInput style={{ color: theme.colors.text, fontSize: 15, flex: 1, outlineStyle: 'none' }} value={editUsername} onChangeText={setEditUsername} placeholder="usuario" placeholderTextColor={theme.colors.textSecondary} autoCapitalize="none" autoFocus />
                      </View>
                    ) : (
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => setEditingField('username')}
                        style={[styles.editInput, { borderColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.isDark ? '#1E293B' : '#F8FAFC' }]}
                      >
                        <Text style={{ color: theme.colors.text, fontSize: 15, flex: 1 }}>@{editUsername || user.username}</Text>
                        <Ionicons name="pencil-outline" size={18} color={theme.colors.orange} />
                      </TouchableOpacity>
                    )}
                  </View>
                )}
                <View style={styles.editField}>
                  <Text style={[styles.editLabel, { color: theme.colors.textSecondary }]}>Email</Text>
                  <View style={[styles.editInput, { borderColor: theme.colors.border, justifyContent: 'center', backgroundColor: theme.isDark ? '#0F172A' : '#F1F5F9' }]}>
                    <Text style={{ color: theme.colors.textSecondary, fontSize: 15 }}>{user?.email}</Text>
                  </View>
                </View>
                <View style={styles.editField}>
                  <Text style={[styles.editLabel, { color: theme.colors.textSecondary }]}>Teléfono</Text>
                  {editingField === 'phone' ? (
                    <TextInput
                      style={[styles.editInput, { color: theme.colors.text, borderColor: theme.colors.orange, backgroundColor: theme.isDark ? '#1E293B' : '#F8FAFC' }]}
                      value={editPhone}
                      onChangeText={setEditPhone}
                      placeholder="+593 99 999 9999"
                      placeholderTextColor={theme.colors.textSecondary}
                      keyboardType="phone-pad"
                      autoFocus
                    />
                  ) : (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => setEditingField('phone')}
                      style={[styles.editInput, { borderColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: theme.isDark ? '#1E293B' : '#F8FAFC' }]}
                    >
                      <Text style={{ color: theme.colors.text, fontSize: 15, flex: 1 }}>{editPhone || '+593 99 999 9999'}</Text>
                      <Ionicons name="pencil-outline" size={18} color={theme.colors.orange} />
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity
                  onPress={() => setPasswordExpanded(prev => !prev)}
                  activeOpacity={0.75}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 14,
                    borderTopWidth: 1,
                    borderBottomWidth: passwordExpanded ? 0 : 1,
                    borderColor: theme.colors.border,
                    marginTop: 4
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="lock-closed-outline" size={18} color={theme.colors.primary} />
                    <Text style={{ color: theme.colors.text, fontSize: 15, fontWeight: '700', marginLeft: 9 }}>
                      Cambiar contraseña
                    </Text>
                  </View>
                  <Ionicons
                    name={passwordExpanded ? 'chevron-up-outline' : 'chevron-down-outline'}
                    size={20}
                    color={theme.colors.textSecondary}
                  />
                </TouchableOpacity>

                {passwordExpanded && (
                  <View style={{
                    borderBottomWidth: 1,
                    borderColor: theme.colors.border,
                    paddingTop: 12,
                    paddingBottom: 4
                  }}>
                    <>
                      <Text style={{ color: theme.colors.textSecondary || theme.colors.secondaryText || '#6B7280', fontSize: 13, marginBottom: 12 }}>
                        Usa al menos 8 caracteres y confirma la nueva contraseña.
                      </Text>
                      {[
                        {
                          key: 'current',
                          value: currentPassword,
                          onChange: setCurrentPassword,
                          placeholder: 'Contraseña actual',
                          visible: showCurrentPassword,
                          onToggle: () => setShowCurrentPassword(v => !v),
                        },
                        {
                          key: 'new',
                          value: newPassword,
                          onChange: setNewPassword,
                          placeholder: 'Nueva contraseña',
                          visible: showNewPassword,
                          onToggle: () => setShowNewPassword(v => !v),
                        },
                        {
                          key: 'confirm',
                          value: passwordConfirmation,
                          onChange: setPasswordConfirmation,
                          placeholder: 'Confirmar nueva contraseña',
                          visible: showConfirmPassword,
                          onToggle: () => setShowConfirmPassword(v => !v),
                        },
                      ].map((field) => (
                        <View
                          key={field.key}
                          style={[
                            styles.editInputRow,
                            {
                              borderColor: theme.colors.border,
                              backgroundColor: theme.isDark ? '#1E293B' : '#F8FAFC',
                              marginBottom: 10,
                            },
                          ]}
                        >
                          <TextInput
                            style={[styles.editInput, { flex: 1, color: theme.colors.text, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0 }]}
                            value={field.value}
                            onChangeText={field.onChange}
                            placeholder={field.placeholder}
                            placeholderTextColor={theme.colors.textSecondary || theme.colors.secondaryText || '#6B7280'}
                            secureTextEntry={!field.visible}
                            autoCapitalize="none"
                            onFocus={() => setTimeout(() => editModalScrollRef.current?.scrollToEnd({ animated: true }), 180)}
                          />
                          <TouchableOpacity
                            onPress={field.onToggle}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            accessibilityLabel={field.visible ? 'Ocultar contraseña' : 'Ver contraseña'}
                            style={{ paddingLeft: 8 }}
                          >
                            <Ionicons
                              name={field.visible ? 'eye-off-outline' : 'eye-outline'}
                              size={20}
                              color={theme.colors.textSecondary || theme.colors.secondaryText || '#6B7280'}
                            />
                          </TouchableOpacity>
                        </View>
                      ))}
                      <TouchableOpacity
                        style={{
                          backgroundColor: theme.colors.orange,
                          alignSelf: 'stretch',
                          minHeight: 48,
                          paddingVertical: 14,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginBottom: 8,
                        }}
                        onPress={handleChangePassword}
                        disabled={passwordSaving}
                      >
                        {passwordSaving
                          ? <ActivityIndicator size="small" color="#fff" />
                          : <Text style={[styles.editModalBtnText, { color: '#FFFFFF' }]}>Actualizar contraseña</Text>}
                      </TouchableOpacity>
                    </>
                  </View>
                )}

                <View style={styles.editModalBtns}>
                  <TouchableOpacity style={[styles.editModalBtn, { borderColor: theme.colors.border, borderWidth: 1.5 }]} onPress={() => setEditModalVisible(false)}>
                    <Text style={[styles.editModalBtnText, { color: theme.colors.text }]}>Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.editModalBtn, { backgroundColor: theme.colors.orange }]} onPress={handleSaveProfile} disabled={saving}>
                    {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={[styles.editModalBtnText, { color: '#FFFFFF' }]}>Guardar</Text>}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Modal confirmar eliminación permanente de cuenta */}
      <Modal
        visible={deleteAccountModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !deletingAccount && setDeleteAccountModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ width: '100%', maxWidth: 420 }}
          >
            <View style={{ backgroundColor: cardBg, borderColor: cardBorder, borderWidth: 1, borderRadius: 20, padding: 24 }}>
              <View style={{ alignItems: 'center', marginBottom: 16 }}>
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(239,68,68,0.14)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                  <Ionicons name="warning-outline" size={28} color="#EF4444" />
                </View>
                <Text style={[styles.editModalTitle, { color: textMain, marginBottom: 8, textAlign: 'center' }]}>
                  Eliminar Cuenta Permanentemente
                </Text>
                <Text style={{ color: textMuted, fontSize: 13.5, textAlign: 'center', lineHeight: 20 }}>
                  Se eliminarán tus datos personales (nombre, correo, teléfono, foto y acceso) de forma irreversible. Si tienes una membresía activa perderás el acceso.
                </Text>
              </View>

              <Text style={[styles.editLabel, { color: textMain }]}>
                Escribe <Text style={{ color: '#EF4444', fontWeight: '800' }}>ELIMINAR</Text> para confirmar:
              </Text>
              <TextInput
                style={[styles.editInput, { color: textMain, borderColor: deleteAccountError ? '#EF4444' : cardBorder, backgroundColor: theme.isDark ? '#1E293B' : '#F8FAFC', marginBottom: 10 }]}
                value={deleteConfirmationText}
                onChangeText={(text) => {
                  setDeleteConfirmationText(text);
                  if (deleteAccountError) setDeleteAccountError('');
                }}
                placeholder="ELIMINAR"
                placeholderTextColor={textMuted}
                autoCapitalize="characters"
                editable={!deletingAccount}
              />

              {deleteAccountError ? (
                <Text style={{ color: '#EF4444', fontSize: 12.5, fontWeight: '600', marginBottom: 10 }}>
                  {deleteAccountError}
                </Text>
              ) : null}

              <View style={styles.editModalBtns}>
                <TouchableOpacity
                  style={[styles.editModalBtn, { borderColor: cardBorder, borderWidth: 1.5 }]}
                  onPress={() => setDeleteAccountModalVisible(false)}
                  disabled={deletingAccount}
                >
                  <Text style={[styles.editModalBtnText, { color: textMain }]}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.editModalBtn,
                    { backgroundColor: '#DC2626', opacity: deleteConfirmationText.trim().toUpperCase() === 'ELIMINAR' && !deletingAccount ? 1 : 0.5 },
                  ]}
                  disabled={deletingAccount}
                  onPress={async () => {
                    if (deleteConfirmationText.trim().toUpperCase() !== 'ELIMINAR') {
                      setDeleteAccountError('Debes escribir ELIMINAR exactamente para confirmar.');
                      return;
                    }
                    setDeletingAccount(true);
                    setDeleteAccountError('');
                    try {
                      const res = await ProfileAPI.deleteAccount('ELIMINAR');
                      if (res.success) {
                        setDeleteAccountModalVisible(false);
                        await logout();
                        Alert.alert('Cuenta eliminada', 'Tus datos personales fueron eliminados permanentemente.');
                      } else {
                        setDeleteAccountError(res.error || 'No se pudo eliminar la cuenta.');
                      }
                    } finally {
                      setDeletingAccount(false);
                    }
                  }}
                >
                  {deletingAccount ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={[styles.editModalBtnText, { color: '#FFFFFF' }]}>Eliminar</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Modal visor de comprobante */}
      <Modal
        visible={!!receiptViewerUri}
        transparent
        animationType="fade"
        onRequestClose={() => setReceiptViewerUri(null)}
      >
        <View style={styles.receiptModalOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setReceiptViewerUri(null)}
          />
          <View style={[styles.receiptModalCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <View style={styles.receiptModalHeader}>
              <Text style={[styles.receiptModalTitle, { color: textMain }]}>Comprobante de pago</Text>
              <TouchableOpacity
                onPress={() => setReceiptViewerUri(null)}
                style={styles.receiptModalClose}
              >
                <Ionicons name="close" size={22} color={textMain} />
              </TouchableOpacity>
            </View>
            {receiptViewerUri && (
              <Image
                source={{ uri: receiptViewerUri }}
                style={styles.receiptImage}
                contentFit="contain"
                cachePolicy="memory-disk"
                priority="high"
                transition={0}
              />
            )}
            <Text style={[styles.receiptModalNote, { color: textMuted }]}>
              Comprobante registrado en el sistema.
            </Text>
          </View>
        </View>
      </Modal>

      <CustomAlertModal
        visible={confirmModalState.visible}
        title={confirmModalState.title}
        message={confirmModalState.message}
        showCancel={confirmModalState.showCancel !== false}
        cancelText={confirmModalState.cancelText || "Cancelar"}
        confirmText={confirmModalState.confirmText || "Aceptar"}
        isDestructive={confirmModalState.isDestructive}
        type={confirmModalState.type}
        onClose={() => setConfirmModalState(prev => ({ ...prev, visible: false }))}
        onConfirm={confirmModalState.onConfirm}
      />

      <ReceiptUploader
        visible={renewReceiptVisible}
        onClose={() => setRenewReceiptVisible(false)}
        onUpload={handleRenewReceiptUpload}
      />

      <BillingModal
        visible={renewBillingVisible}
        onClose={() => setRenewBillingVisible(false)}
        onConfirm={handleConfirmRenewBilling}
        initialData={user}
      />

      <OrderConfirmationModal
        visible={renewConfirmVisible}
        type="subscription"
        onClose={() => setRenewConfirmVisible(false)}
        onGoToOrders={() => setRenewConfirmVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mainContent: { padding: 24, paddingBottom: 140, alignSelf: 'center', width: '100%', maxWidth: 1400 },

  drawerOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 40 },
  drawerContainer: { position: 'absolute', top: 0, bottom: 0, left: 0, zIndex: 50, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 20, elevation: 10 },
  drawer: { flex: 1, minHeight: 0, paddingTop: 60, paddingHorizontal: 20, paddingBottom: 16 },
  drawerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 40 },
  drawerTitle: { fontSize: 24, fontWeight: '800' },
  drawerSection: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginBottom: 12 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  drawerItemText: { fontSize: 16, fontWeight: '600', flex: 1 },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 32, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(220, 38, 38, 0.2)' },
  logoutText: { color: '#DC2626', fontSize: 16, fontWeight: '700' },

  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  menuButton: { padding: 10, borderRadius: 14, borderWidth: 1 },
  themeButton: { padding: 10, borderRadius: 14, borderWidth: 1 },

  heroHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 20, gap: 16 },
  heroTextContainer: { flex: 1 },
  heroGreeting: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, fontFamily: Platform.OS === 'web' ? 'Plus Jakarta Sans, sans-serif' : undefined },
  heroLevel: { fontSize: 14, fontWeight: '600', marginTop: 4 },

  headerXpContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 12 },
  headerXpBarBg: { height: 6, borderRadius: 3, flex: 1, overflow: 'hidden' },
  headerXpBarFill: { height: '100%', borderRadius: 3 },
  headerXpValue: { fontSize: 12, fontWeight: '700' },

  headerAvatarWrapper: { width: 64, height: 64, borderRadius: 32, position: 'relative', marginRight: 4 },
  headerAvatar: { width: '100%', height: '100%', borderRadius: 32, borderWidth: 2, borderColor: '#FB923C' },
  headerAvatarPlaceholder: { width: '100%', height: '100%', borderRadius: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FB923C' },
  avatarEditBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#FB923C', width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },

  statsSectionRow: { flexDirection: 'row', gap: 20, marginVertical: 24 },
  statsSectionStacked: { flexDirection: 'column', gap: 16, marginVertical: 24 },
  statCard: { flex: 1, padding: 20, borderRadius: 24, borderWidth: 1, flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  statIconWrapper: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  statContent: { flex: 1 },
  statValue: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, fontFamily: Platform.OS === 'web' ? 'Plus Jakarta Sans, sans-serif' : undefined },
  statLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 2 },
  statDesc: { fontSize: 12, marginTop: 6, lineHeight: 16 },

  sectionTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, marginBottom: 16, marginTop: 8 },

  loadingCard: { height: 200, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  noSubCard: { padding: 32, borderRadius: 28, borderWidth: 1, alignItems: 'center', textAlign: 'center', marginBottom: 24 },
  noSubTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  noSubDesc: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  primaryActionButton: { backgroundColor: '#FB923C', height: 52, borderRadius: 16, width: '100%', alignItems: 'center', justifyContent: 'center' },
  primaryActionButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },

  platinumCardOuter: { borderRadius: 28, overflow: 'hidden', marginBottom: 24 },
  platinumCard: { borderRadius: 28, padding: 32, borderWidth: 1 },
  platinumCardSmall: { padding: 20 },
  platinumHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  platinumPlanContainer: { flex: 1, minWidth: 0 },
  platinumPlanName: { fontSize: 24, fontWeight: '800', color: '#FB923C', marginTop: 4, fontFamily: Platform.OS === 'web' ? 'Plus Jakarta Sans, sans-serif' : undefined },
  platinumPlanNameSmall: { fontSize: 19 },
  platinumBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 99 },
  platinumBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },

  platinumBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginVertical: 24 },
  platinumBodySmall: { flexDirection: 'column', alignItems: 'stretch', marginVertical: 16 },
  platinumPriceSection: { flexDirection: 'row', alignItems: 'baseline' },
  platinumPrice: { fontSize: 48, fontWeight: '800', letterSpacing: -1, fontFamily: Platform.OS === 'web' ? 'Plus Jakarta Sans, sans-serif' : undefined },
  platinumPeriod: { fontSize: 14, fontWeight: '600', marginLeft: 2 },
  platinumDetailList: { gap: 8 },
  platinumDetailItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  platinumDetailText: { flex: 1, fontSize: 13, fontWeight: '600' },

  renewalSection: { marginBottom: 24 },
  renewalBarBg: { height: 6, borderRadius: 3, width: '100%' },
  renewalBarFill: { height: '100%', borderRadius: 3 },
  renewalText: { fontSize: 12, fontWeight: '600', marginTop: 8 },

  platinumActions: { flexDirection: 'row', gap: 12 },
  platinumButtonOutlined: { flex: 1, height: 52, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  platinumButtonTextOutlined: { fontSize: 13, fontWeight: '800', letterSpacing: 0.5 },
  platinumButtonSolid: { flex: 1.2, height: 52, borderRadius: 16, backgroundColor: '#FB923C', alignItems: 'center', justifyContent: 'center' },
  platinumButtonTextSolid: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 0.5 },

  bottomSectionRow: { flexDirection: 'row', gap: 24, marginVertical: 24 },
  bottomSectionStacked: { flexDirection: 'column', gap: 24, marginVertical: 24 },
  bottomColLeft: { flex: 1 },
  bottomColRight: { flex: 1.5 },
  bottomColMobile: { width: '100%' },

  rejectionSection: { marginBottom: 12 },
  rejectionCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    marginBottom: 10,
  },
  rejectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rejectionTitle: { fontSize: 15, fontWeight: '800' },
  rejectionText: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
  rejectionActionsRow: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  rejectionActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: '#FB923C',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  rejectionActionBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  rejectionActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  benefitsContainer: { borderRadius: 28, borderWidth: 1, padding: 24, gap: 16 },
  benefitsHeaderTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 1.5, textTransform: 'uppercase' },
  benefitsGrid: { gap: 12 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  benefitText: { fontSize: 13, fontWeight: '500', lineHeight: 18 },

  purchaseContainer: { borderRadius: 28, borderWidth: 1, paddingHorizontal: 24 },
  purchaseItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 18, borderBottomWidth: 1 },
  purchaseImg: { width: 56, height: 56, borderRadius: 14, marginRight: 16 },
  purchaseInfo: { flex: 1 },
  purchaseName: { fontSize: 14, fontWeight: '700' },
  purchaseDate: { fontSize: 12, marginTop: 4, fontWeight: '500' },
  purchaseRight: { alignItems: 'flex-end', marginLeft: 12 },
  purchasePrice: { fontSize: 14, fontWeight: '800', marginBottom: 4 },
  purchaseBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  purchaseBadgeText: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },

  editModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  editModalKeyboard: { width: '100%', maxHeight: '92%', justifyContent: 'flex-end' },
  editModalContent: { width: '100%', maxHeight: '100%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 24 },
  editModalTitle: { fontSize: 22, fontWeight: '800', marginBottom: 20, textAlign: 'center' },
  editPhotoSection: { alignItems: 'center', marginBottom: 24 },
  avatarWrapper: { width: 80, height: 80, position: 'relative' },
  editAvatar: { width: 80, height: 80, borderRadius: 40, borderWidth: 2.5, borderColor: '#E5E7EB' },
  editAvatarPlaceholder: { width: 80, height: 80, borderRadius: 40, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  editCameraOverlay: { position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  changePhotoText: { marginTop: 12, fontSize: 14, fontWeight: '600' },
  editField: { marginBottom: 16 },
  editLabel: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  editInput: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, fontWeight: '500' },
  editInputRow: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  editModalBtns: { flexDirection: 'row', gap: 12, marginTop: 8 },
  editModalBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  editModalBtnText: { fontSize: 15, fontWeight: '700' },

  /* Guest View Styles */
  guestContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  guestCard: { width: '100%', maxWidth: 400, borderRadius: 24, borderWidth: 1, padding: 28, alignItems: 'center', textAlign: 'center', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 15, elevation: 2 },
  iconContainer: { width: 90, height: 90, borderRadius: 45, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  guestTitle: { fontSize: 24, fontWeight: '800', marginBottom: 10 },
  guestSubtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  guestBtn: { width: '100%', height: 50, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  guestBtnText: { color: '#FFF', fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },

  /* Accordion / collapsible sections */
  accordionCard: { borderRadius: 20, borderWidth: 1, overflow: 'hidden', marginBottom: 0 },
  accordionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18 },
  accordionHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 },
  accordionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  accordionTitle: { fontSize: 15, fontWeight: '700' },
  accordionSub: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  accordionBody: { borderTopWidth: 1, paddingHorizontal: 18 },

  /* Subscription history item */
  subHistoryItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  subHistoryLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  subHistoryDot: { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },

  subReceiptBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    marginTop: 4,
  },
  subReceiptBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#10B981',
  },
  receiptModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 9999,
  },
  receiptModalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    maxHeight: '85%',
  },
  receiptModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  receiptModalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  receiptModalClose: {
    padding: 6,
  },
  receiptImage: {
    width: '100%',
    height: 320,
    borderRadius: 12,
    backgroundColor: '#0f172a',
  },
  receiptModalNote: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
  },
  expiryAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 16,
    width: '100%',
  },
  expiryAlertCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 2,
    fontFamily: Platform.OS === 'web' ? 'Plus Jakarta Sans, sans-serif' : undefined,
  },
  expiryAlertCardText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    fontFamily: Platform.OS === 'web' ? 'Plus Jakarta Sans, sans-serif' : undefined,
  },
});
