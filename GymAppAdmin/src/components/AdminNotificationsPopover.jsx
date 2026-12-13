import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  CheckSquare,
  ChevronRight,
  CreditCard,
  RefreshCw,
  ShoppingBag,
  Square,
  Trash2,
  X,
} from 'lucide-react';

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

function getPresentation(type = '') {
  if (type === 'order_request' || type.includes('order')) {
    return { Icon: ShoppingBag, color: '#10b981', actionLabel: 'Revisar pedido' };
  }
  if (type === 'subscription_request' || type.includes('subscription')) {
    return { Icon: CreditCard, color: 'var(--primary)', actionLabel: 'Revisar suscripción' };
  }
  return { Icon: Bell, color: '#f59e0b', actionLabel: 'Ver detalle' };
}

export default function AdminNotificationsPopover({
  popoverRef,
  notifications,
  unreadCount,
  filter,
  onFilterChange,
  onRefresh,
  onMarkAllRead,
  onNotificationClick,
  onRemove,
  onRemoveBulk,
  onClose,
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const counts = useMemo(() => ({
    all: notifications.length,
    unread: notifications.filter(n => !n.read_at).length,
    subscriptions: notifications.filter(n => (n.type || '').includes('subscription')).length,
    orders: notifications.filter(n => (n.type || '').includes('order')).length,
  }), [notifications]);

  const filtered = useMemo(() => notifications.filter((n) => {
    if (filter === 'unread') return !n.read_at;
    if (filter === 'subscriptions') return (n.type || '').includes('subscription');
    if (filter === 'orders') return (n.type || '').includes('order');
    return true;
  }), [notifications, filter]);

  const grouped = useMemo(() => {
    const today = [];
    const earlier = [];
    for (const item of filtered) {
      if (isToday(item.created_at)) today.push(item);
      else earlier.push(item);
    }
    return { today, earlier };
  }, [filtered]);

  useEffect(() => {
    const validIds = new Set(notifications.map(n => n.id));
    setSelectedIds(prev => prev.filter(id => validIds.has(id)));
  }, [notifications]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredSelected = filtered.length > 0 && filtered.every(n => selectedSet.has(n.id));

  const toggleSelect = (id) => {
    setSelectedIds(prev => (
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    ));
  };

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map(n => n.id));
      setSelectedIds(prev => prev.filter(id => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filtered.map(n => n.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    const idsToDelete = [...selectedIds];
    setSelectedIds([]);
    if (onRemoveBulk) {
      onRemoveBulk(idsToDelete);
    } else {
      idsToDelete.forEach(id => onRemove(id));
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setRefreshing(false), 300);
    }
  };

  const renderCard = (notification) => {
    const isUnread = !notification.read_at;
    const isSelected = selectedSet.has(notification.id);
    const { Icon, color, actionLabel } = getPresentation(notification.type);

    return (
      <div
        key={notification.id}
        className={`admin-notification-item ${isUnread ? 'admin-notification-item--unread' : 'admin-notification-item--read'} ${isSelected ? 'admin-notification-item--selected' : ''}`}
        style={{ '--notification-accent': color }}
        role="button"
        tabIndex={0}
        onClick={() => onNotificationClick(notification)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onNotificationClick(notification);
          }
        }}
      >
        <button
          type="button"
          className={`admin-notification-checkbox ${isSelected ? 'is-checked' : ''}`}
          aria-label={isSelected ? 'Deseleccionar notificación' : 'Seleccionar notificación'}
          title={isSelected ? 'Deseleccionar' : 'Seleccionar'}
          onClick={(event) => {
            event.stopPropagation();
            toggleSelect(notification.id);
          }}
        >
          {isSelected ? <CheckSquare size={15} /> : <Square size={15} />}
        </button>

        <div className="admin-notification-icon">
          <Icon size={18} />
        </div>

        <div className="admin-notification-content">
          <div className="admin-notification-title-row">
            <strong>{notification.title}</strong>
            <div className="admin-notification-meta-actions">
              {isUnread && <span className="admin-notification-dot" aria-label="Sin leer" />}
              <button
                type="button"
                className="admin-notification-dismiss"
                aria-label="Eliminar notificación"
                title="Eliminar notificación"
                onClick={(event) => {
                  event.stopPropagation();
                  onRemove(notification.id);
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          <p>{notification.message}</p>

          <div className="admin-notification-footer">
            <small>{formatRelativeTime(notification.created_at)}</small>
            <span className="admin-notification-link">
              {actionLabel}
              <ChevronRight size={13} />
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div ref={popoverRef} className="admin-notification-popover" role="dialog" aria-label="Centro de notificaciones">
      <div className="admin-notification-header">
        <div className="admin-notification-header-left">
          <div className="admin-notification-header-badge">
            <Bell size={18} />
          </div>
          <div>
            <div className="admin-notification-header-title">
              <strong>Notificaciones</strong>
              {unreadCount > 0 && <span className="admin-notification-pill">{unreadCount}</span>}
            </div>
            <span className="admin-notification-subtitle">
              {unreadCount > 0
                ? `Tienes ${unreadCount} aviso${unreadCount === 1 ? '' : 's'} sin leer`
                : 'Todo al día'}
            </span>
          </div>
        </div>

        <div className="admin-notification-header-tools">
          <button
            type="button"
            className={`admin-notification-icon-btn ${refreshing ? 'is-spinning' : ''}`}
            onClick={handleRefresh}
            title="Actualizar notificaciones"
            aria-label="Actualizar notificaciones"
          >
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            className="admin-notification-icon-btn"
            onClick={onClose}
            title="Cerrar"
            aria-label="Cerrar notificaciones"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="admin-notification-toolbar">
        <div className="admin-notification-filters" role="tablist" aria-label="Filtrar notificaciones">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={filter === item.key}
              className={filter === item.key ? 'is-active' : ''}
              onClick={() => onFilterChange(item.key)}
            >
              {item.label}
              {counts[item.key] > 0 && <span>{counts[item.key]}</span>}
            </button>
          ))}
        </div>

        {(unreadCount > 0 || filtered.length > 0) && (
          <div className="admin-notification-bulk-bar">
            {filtered.length > 0 && (
              <button type="button" className="admin-notification-select-all" onClick={toggleSelectAll}>
                {allFilteredSelected ? <CheckSquare size={14} /> : <Square size={14} />}
                <span>{allFilteredSelected ? 'Deseleccionar' : 'Seleccionar todo'}</span>
              </button>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginLeft: 'auto' }}>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  className="admin-notification-delete-selected"
                  onClick={handleDeleteSelected}
                >
                  <Trash2 size={13} />
                  <span>Eliminar ({selectedIds.length})</span>
                </button>
              )}
              {unreadCount > 0 && (
                <button type="button" className="admin-notification-mark-all" onClick={onMarkAllRead}>
                  <CheckCheck size={14} />
                  <span>Marcar leídas</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="admin-notification-list">
        {filtered.length === 0 ? (
          <div className="admin-notification-empty">
            <div className="admin-notification-empty-icon">
              <BellOff size={24} />
            </div>
            <strong>
              {filter === 'all' ? 'Sin notificaciones por ahora' : 'No hay avisos en esta categoría'}
            </strong>
            <span>Aquí aparecerán nuevas solicitudes de suscripción y pedidos de clientes.</span>
          </div>
        ) : (
          <>
            {grouped.today.length > 0 && (
              <div className="admin-notification-section">
                <div className="admin-notification-section-title">HOY</div>
                {grouped.today.map(renderCard)}
              </div>
            )}
            {grouped.earlier.length > 0 && (
              <div className="admin-notification-section">
                <div className="admin-notification-section-title">ANTERIORES</div>
                {grouped.earlier.map(renderCard)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
