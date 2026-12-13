import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationContext';
import { useResponsive } from '../hooks/useResponsive';
import { navigateFromNotification } from '../navigation/navigationRef';

const BRAND_ORANGE = '#FF6A1A';

const FILTERS = [
  { key: 'all', label: 'Todas' },
  { key: 'unread', label: 'No leídas' },
  { key: 'subscriptions', label: 'Suscripciones' },
  { key: 'orders', label: 'Pedidos' },
];

function formatRelativeTime(dateInput) {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'Ahora';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `Hace ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} d`;
  return date.toLocaleDateString('es-EC', { day: '2-digit', month: 'short' });
}

function isToday(dateInput) {
  if (!dateInput) return false;
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function getNotificationMeta(type = '') {
  if (type === 'subscription_approved' || type === 'order_approved') {
    return { accent: '#10B981', icon: 'checkmark-circle-outline' };
  }
  if (type === 'subscription_rejected' || type === 'order_rejected') {
    return { accent: '#EF4444', icon: 'close-circle-outline' };
  }
  if (type === 'subscription_expiring') {
    return { accent: '#F59E0B', icon: 'warning-outline' };
  }
  if (type.includes('order')) {
    return { accent: BRAND_ORANGE, icon: 'bag-handle-outline' };
  }
  if (type.includes('subscription')) {
    return { accent: BRAND_ORANGE, icon: 'card-outline' };
  }
  return { accent: BRAND_ORANGE, icon: 'notifications-outline' };
}

export default function NotificationsModal({ visible, onClose }) {
  const { isDark } = useTheme();
  const { isSmallScreen, width } = useResponsive();
  const { bottom: safeBottom } = useSafeAreaInsets();
  const {
    notifications,
    unreadCount,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteBulkNotifications,
  } = useNotifications();

  const [activeFilter, setActiveFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const animValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      animValue.setValue(0);
      Animated.spring(animValue, {
        toValue: 1,
        useNativeDriver: Platform.OS !== 'web',
        damping: 22,
        stiffness: 220,
      }).start();
    }
  }, [visible, animValue]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchNotifications(true);
    } finally {
      setRefreshing(false);
    }
  };

  const counts = useMemo(() => ({
    all: notifications.length,
    unread: notifications.filter(n => !n.read_at).length,
    subscriptions: notifications.filter(n => (n.type || '').includes('subscription')).length,
    orders: notifications.filter(n => (n.type || '').includes('order')).length,
  }), [notifications]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter(n => {
      if (activeFilter === 'unread') return !n.read_at;
      if (activeFilter === 'subscriptions') return (n.type || '').includes('subscription');
      if (activeFilter === 'orders') return (n.type || '').includes('order');
      return true;
    });
  }, [notifications, activeFilter]);

  const grouped = useMemo(() => {
    const today = [];
    const earlier = [];
    for (const item of filteredNotifications) {
      if (isToday(item.created_at)) today.push(item);
      else earlier.push(item);
    }
    return { today, earlier };
  }, [filteredNotifications]);

  useEffect(() => {
    const validIds = new Set(notifications.map(n => n.id));
    setSelectedIds(prev => prev.filter(id => validIds.has(id)));
  }, [notifications]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredSelected = filteredNotifications.length > 0 && filteredNotifications.every(n => selectedSet.has(n.id));

  const toggleSelect = (id) => {
    setSelectedIds(prev => (
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    ));
  };

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredNotifications.map(n => n.id));
      setSelectedIds(prev => prev.filter(id => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredNotifications.map(n => n.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    const idsToDelete = [...selectedIds];
    setSelectedIds([]);
    if (deleteBulkNotifications) {
      deleteBulkNotifications(idsToDelete);
    } else {
      idsToDelete.forEach(id => deleteNotification(id));
    }
  };

  const handleCardPress = (notification) => {
    if (!notification.read_at) {
      markAsRead(notification.id);
    }
    onClose();
    navigateFromNotification({
      notificationId: notification.id,
      type: notification.type,
      ...(notification.data || {}),
    });
  };

  // Theme tokens
  const sheetBg = isDark ? '#111622' : '#FFFFFF';
  const cardReadBg = isDark ? '#161C2B' : '#F8FAFC';
  const textPrimary = isDark ? '#F1F5F9' : '#0F172A';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';
  const borderColor = isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0';
  const chipBg = isDark ? '#1B2234' : '#F1F5F9';

  const sheetAnimatedStyle = isSmallScreen
    ? {
        transform: [
          {
            translateY: animValue.interpolate({
              inputRange: [0, 1],
              outputRange: [260, 0],
            }),
          },
        ],
        opacity: animValue,
      }
    : {
        transform: [
          {
            scale: animValue.interpolate({
              inputRange: [0, 1],
              outputRange: [0.95, 1],
            }),
          },
        ],
        opacity: animValue,
      };

  const renderCard = (notification) => {
    const isUnread = !notification.read_at;
    const isSelected = selectedSet.has(notification.id);
    const { accent, icon } = getNotificationMeta(notification.type);

    return (
      <TouchableOpacity
        key={notification.id}
        activeOpacity={0.82}
        onPress={() => handleCardPress(notification)}
        style={[
          styles.card,
          {
            borderColor: isSelected
              ? BRAND_ORANGE
              : (isUnread ? `${accent}66` : borderColor),
            backgroundColor: isSelected
              ? (isDark ? 'rgba(255,106,26,0.14)' : 'rgba(255,106,26,0.08)')
              : (isUnread
                ? (isDark ? `${accent}16` : `${accent}0D`)
                : cardReadBg),
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => toggleSelect(notification.id)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 8 }}
          accessibilityLabel={isSelected ? 'Deseleccionar notificación' : 'Seleccionar notificación'}
          style={styles.checkboxBtn}
        >
          <Ionicons
            name={isSelected ? 'checkbox' : 'square-outline'}
            size={18}
            color={isSelected ? BRAND_ORANGE : textSecondary}
          />
        </TouchableOpacity>

        <View style={[styles.cardIconBox, { backgroundColor: `${accent}20` }]}>
          <Ionicons name={icon} size={20} color={accent} />
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <Text
              numberOfLines={1}
              style={[
                styles.cardTitle,
                { color: textPrimary, fontWeight: isUnread ? '800' : '700' },
              ]}
            >
              {notification.title}
            </Text>

            <View style={styles.cardActions}>
              {isUnread && <View style={[styles.unreadDot, { backgroundColor: accent }]} />}
              <TouchableOpacity
                onPress={() => deleteNotification(notification.id)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="Eliminar notificación"
                style={styles.deleteBtn}
              >
                <Ionicons name="trash-outline" size={15} color={textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <Text style={[styles.cardMessage, { color: textSecondary }]}>
            {notification.message}
          </Text>

          <View style={styles.cardFooter}>
            <Text style={[styles.cardTime, { color: textSecondary }]}>
              {formatRelativeTime(notification.created_at)}
            </Text>
            <View style={styles.cardLink}>
              <Text style={[styles.cardLinkText, { color: accent }]}>Ver detalle</Text>
              <Ionicons name="chevron-forward" size={13} color={accent} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderSection = (title, items) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.sectionWrap}>
        <Text style={[styles.sectionTitle, { color: textSecondary }]}>{title}</Text>
        {items.map(renderCard)}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          isSmallScreen ? styles.backdropMobile : styles.backdropDesktop,
        ]}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />

        <Animated.View
          style={[
            styles.panel,
            {
              backgroundColor: sheetBg,
              borderColor,
              paddingBottom: isSmallScreen ? Math.max(safeBottom, 14) : 12,
              width: isSmallScreen ? '100%' : Math.min(width - 32, 420),
            },
            isSmallScreen ? styles.panelMobile : styles.panelDesktop,
            sheetAnimatedStyle,
          ]}
        >
          {isSmallScreen && (
            <View style={[styles.dragHandle, { backgroundColor: isDark ? '#334155' : '#CBD5E1' }]} />
          )}

          {/* Header */}
          <View style={[styles.header, { borderBottomColor: borderColor }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.headerBell, { backgroundColor: `${BRAND_ORANGE}20` }]}>
                <Ionicons name="notifications" size={20} color={BRAND_ORANGE} />
              </View>
              <View>
                <View style={styles.headerTitleRow}>
                  <Text style={[styles.headerTitle, { color: textPrimary }]}>Notificaciones</Text>
                  {unreadCount > 0 && (
                    <View style={styles.unreadPill}>
                      <Text style={styles.unreadPillText}>{unreadCount}</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.headerSub, { color: textSecondary }]}>
                  {unreadCount > 0
                    ? `Tienes ${unreadCount} aviso${unreadCount === 1 ? '' : 's'} sin leer`
                    : 'Todo al día'}
                </Text>
              </View>
            </View>

            <View style={styles.headerRight}>
              <TouchableOpacity
                onPress={handleRefresh}
                style={[styles.iconCircle, { backgroundColor: chipBg }]}
                accessibilityLabel="Actualizar notificaciones"
              >
                <Ionicons name="refresh" size={17} color={textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.iconCircle, { backgroundColor: chipBg }]}
                accessibilityLabel="Cerrar notificaciones"
              >
                <Ionicons name="close" size={18} color={textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Filters + Mark all */}
          <View style={[styles.toolbar, { borderBottomColor: borderColor }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsScroll}
            >
              {FILTERS.map((filter) => {
                const isActive = activeFilter === filter.key;
                const count = counts[filter.key];
                return (
                  <TouchableOpacity
                    key={filter.key}
                    onPress={() => setActiveFilter(filter.key)}
                    activeOpacity={0.8}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: isActive ? BRAND_ORANGE : chipBg,
                        borderColor: isActive ? BRAND_ORANGE : borderColor,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: isActive ? '#FFFFFF' : textSecondary },
                      ]}
                    >
                      {filter.label}
                    </Text>
                    {count > 0 && (
                      <View
                        style={[
                          styles.chipCount,
                          {
                            backgroundColor: isActive
                              ? 'rgba(255,255,255,0.24)'
                              : (isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0'),
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipCountText,
                            { color: isActive ? '#FFFFFF' : textPrimary },
                          ]}
                        >
                          {count}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {(filteredNotifications.length > 0 || unreadCount > 0) && (
              <View style={styles.bulkBar}>
                {filteredNotifications.length > 0 && (
                  <TouchableOpacity onPress={toggleSelectAll} style={styles.selectAllBtn}>
                    <Ionicons
                      name={allFilteredSelected ? 'checkbox' : 'square-outline'}
                      size={15}
                      color={allFilteredSelected ? BRAND_ORANGE : textSecondary}
                    />
                    <Text style={[styles.selectAllText, { color: allFilteredSelected ? BRAND_ORANGE : textSecondary }]}>
                      {allFilteredSelected ? 'Deseleccionar' : 'Seleccionar todo'}
                    </Text>
                  </TouchableOpacity>
                )}

                <View style={styles.bulkRightActions}>
                  {selectedIds.length > 0 && (
                    <TouchableOpacity onPress={handleDeleteSelected} style={styles.deleteSelectedBtn}>
                      <Ionicons name="trash-outline" size={14} color="#EF4444" />
                      <Text style={styles.deleteSelectedText}>Eliminar ({selectedIds.length})</Text>
                    </TouchableOpacity>
                  )}
                  {unreadCount > 0 && (
                    <TouchableOpacity onPress={markAllAsRead} style={styles.markAllBtn}>
                      <Ionicons name="checkmark-done-outline" size={15} color={BRAND_ORANGE} />
                      <Text style={styles.markAllText}>Marcar leídas</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}
          </View>

          {/* List */}
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                colors={[BRAND_ORANGE]}
                tintColor={BRAND_ORANGE}
              />
            }
          >
            {filteredNotifications.length === 0 ? (
              <View style={styles.emptyWrap}>
                <View style={[styles.emptyCircle, { backgroundColor: `${BRAND_ORANGE}15` }]}>
                  <Ionicons name="notifications-off-outline" size={32} color={BRAND_ORANGE} />
                </View>
                <Text style={[styles.emptyTitle, { color: textPrimary }]}>
                  {activeFilter === 'all'
                    ? 'Sin notificaciones por ahora'
                    : 'No hay notificaciones en esta categoría'}
                </Text>
                <Text style={[styles.emptySub, { color: textSecondary }]}>
                  Aquí verás aprobaciones de suscripciones, pedidos y avisos de vencimiento.
                </Text>
              </View>
            ) : (
              <>
                {renderSection('HOY', grouped.today)}
                {renderSection('ANTERIORES', grouped.earlier)}
              </>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  backdropMobile: {
    justifyContent: 'flex-end',
  },
  backdropDesktop: {
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 68,
    paddingRight: 16,
  },
  panel: {
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  panelMobile: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderBottomWidth: 0,
    maxHeight: '86%',
  },
  panelDesktop: {
    borderRadius: 20,
    maxHeight: '80%',
  },
  dragHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerBell: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  unreadPill: {
    backgroundColor: BRAND_ORANGE,
    borderRadius: 99,
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbar: {
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  chipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipCount: {
    borderRadius: 99,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  chipCountText: {
    fontSize: 10,
    fontWeight: '800',
  },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 2,
  },
  selectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  selectAllText: {
    fontSize: 12,
    fontWeight: '700',
  },
  bulkRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginLeft: 'auto',
  },
  deleteSelectedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  deleteSelectedText: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '700',
  },
  checkboxBtn: {
    paddingTop: 2,
    alignSelf: 'flex-start',
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  markAllText: {
    color: BRAND_ORANGE,
    fontSize: 12,
    fontWeight: '700',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  sectionWrap: {
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginLeft: 4,
    marginBottom: 8,
  },
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 13,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 8,
  },
  cardIconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    flex: 1,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  deleteBtn: {
    padding: 2,
  },
  cardMessage: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  cardTime: {
    fontSize: 11,
    fontWeight: '600',
  },
  cardLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  cardLinkText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  emptyCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
  },
});
