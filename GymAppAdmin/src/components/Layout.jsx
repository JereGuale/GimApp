import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { 
  LayoutDashboard, 
  CreditCard, 
  ShoppingBag, 
  Tags, 
  Users, 
  Package, 
  Image, 
  TrendingUp, 
  Settings,
  LogOut,
  Bell,
  Sun,
  Moon,
  Menu,
  Landmark
} from 'lucide-react';
import './Layout.css';
import { apiFetch } from '../api/client';
import AdminNotificationsPopover from './AdminNotificationsPopover';

// Navigation groups for the sidebar
const navGroups = [
  {
    title: 'Principal',
    items: [
      { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
      { to: '/reportes', icon: TrendingUp, label: 'Reportes' },
    ]
  },
  {
    title: 'Catálogo',
    items: [
      { to: '/productos', icon: Package, label: 'Productos' },
      { to: '/planes', icon: Tags, label: 'Planes' },
      { to: '/banners', icon: Image, label: 'Banners' },
    ]
  },
  {
    title: 'Ventas',
    items: [
      { to: '/pedidos', icon: ShoppingBag, label: 'Pedidos' },
      { to: '/suscripciones', icon: CreditCard, label: 'Suscripciones' },
    ]
  },
  {
    title: 'Sistema',
    items: [
      { to: '/usuarios', icon: Users, label: 'Usuarios' },
      { to: '/bancos', icon: Landmark, label: 'Cuentas Bancarias' },
      { to: '/ajustes', icon: Settings, label: 'Ajustes' },
    ]
  }
];

// Flatten helper for general queries
const allNavItems = navGroups.flatMap(group => group.items);

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isTabletExpanded, setIsTabletExpanded] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState('all');
  const notificationPopoverRef = useRef(null);
  const notificationsInitializedRef = useRef(false);
  const seenNotificationIdsRef = useRef(new Set());
  const pendingDeleteIdsRef = useRef(new Set());
  const notificationEpochRef = useRef(0);

  const currentItem = allNavItems.find(n => n.to === location.pathname);
  const pageTitle = currentItem?.label || 'Panel';

  const loadNotifications = useCallback(async () => {
    const requestEpoch = notificationEpochRef.current;
    try {
      const data = await apiFetch('/notifications');
      if (requestEpoch !== notificationEpochRef.current) {
        return;
      }
      const next = (Array.isArray(data) ? data : []).filter(
        item => !pendingDeleteIdsRef.current.has(item.id)
      );
      setNotifications(next);
      setUnreadCount(next.filter(notification => !notification.read_at).length);

      if (!notificationsInitializedRef.current) {
        next.forEach(item => seenNotificationIdsRef.current.add(item.id));
        notificationsInitializedRef.current = true;
      } else {
        const newlyArrived = next.filter(
          item => !item.read_at && !seenNotificationIdsRef.current.has(item.id)
        );
        next.forEach(item => seenNotificationIdsRef.current.add(item.id));
        if (
          newlyArrived.length > 0 &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted'
        ) {
          for (const item of newlyArrived) {
            try {
              const browserNotice = new window.Notification(item.title || 'GigaFit Gym Admin', {
                body: item.message || 'Nueva actividad en el panel.',
                icon: '/gigafit-gym-logo.png',
                tag: `gigafit-admin-${item.id}`,
              });
              browserNotice.onclick = () => {
                window.focus();
                navigate(item.type === 'order_request' || item.type?.includes('order') ? '/pedidos' : '/suscripciones');
                browserNotice.close();
              };
            } catch {
              // Ignore browser notification error
            }
          }
        }
      }
    } catch (error) {
      console.error('No se pudieron cargar las notificaciones:', error);
    }
  }, [navigate]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'default') {
      window.Notification.requestPermission().catch(() => {});
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 10000);
    const handleWindowFocus = () => loadNotifications();
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [loadNotifications]);

  useEffect(() => {
    setNotificationsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!notificationsOpen) return;

    const handleOutsideClick = (event) => {
      if (!notificationPopoverRef.current?.contains(event.target) &&
          !event.target.closest('.admin-notification-button')) {
        setNotificationsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [notificationsOpen]);

  const markNotificationAsRead = async (id) => {
    const notification = notifications.find(item => item.id === id);
    if (!notification || notification.read_at) return;

    const readAt = new Date().toISOString();
    setNotifications(current => current.map(item =>
      item.id === id ? { ...item, read_at: readAt } : item
    ));
    setUnreadCount(current => Math.max(0, current - 1));

    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'POST', body: JSON.stringify({}) });
    } catch (error) {
      setNotifications(current => current.map(item =>
        item.id === id ? { ...item, read_at: null } : item
      ));
      setUnreadCount(current => current + 1);
      console.error('No se pudo marcar la notificación:', error);
    }
  };

  const markAllNotificationsAsRead = async () => {
    const readAt = new Date().toISOString();
    setNotifications(current => current.map(notification => ({
      ...notification,
      read_at: notification.read_at || readAt,
    })));
    setUnreadCount(0);

    try {
      await apiFetch('/notifications/read-all', { method: 'POST', body: JSON.stringify({}) });
    } catch (error) {
      console.error('No se pudieron marcar las notificaciones:', error);
      loadNotifications();
    }
  };

  const getNotificationDestination = (notification) => (
    notification.type === 'order_request' || notification.type?.includes('order') ? '/pedidos' : '/suscripciones'
  );

  const handleNotificationClick = async (notification) => {
    if (!notification.read_at) {
      await markNotificationAsRead(notification.id);
    }
    setNotificationsOpen(false);
    navigate(getNotificationDestination(notification));
  };

  const removeNotification = async (id) => {
    notificationEpochRef.current += 1;
    pendingDeleteIdsRef.current.add(id);
    const previous = notifications;
    const nextList = previous.filter(notification => notification.id !== id);
    setNotifications(nextList);
    setUnreadCount(nextList.filter(notification => !notification.read_at).length);

    try {
      await apiFetch(`/notifications/${id}`, { method: 'DELETE' });
    } catch (error) {
      setNotifications(previous);
      setUnreadCount(previous.filter(notification => !notification.read_at).length);
      console.error('No se pudo eliminar la notificación:', error);
    } finally {
      pendingDeleteIdsRef.current.delete(id);
    }
  };

  const removeBulkNotifications = async (ids) => {
    if (!Array.isArray(ids) || ids.length === 0) return;
    const idSet = new Set(ids);
    notificationEpochRef.current += 1;
    ids.forEach(id => pendingDeleteIdsRef.current.add(id));

    const previous = notifications;
    const nextList = previous.filter(notification => !idSet.has(notification.id));
    setNotifications(nextList);
    setUnreadCount(nextList.filter(notification => !notification.read_at).length);

    try {
      await apiFetch('/notifications', {
        method: 'DELETE',
        body: JSON.stringify({ ids }),
      });
    } catch (error) {
      setNotifications(previous);
      setUnreadCount(previous.filter(notification => !notification.read_at).length);
      console.error('No se pudieron eliminar las notificaciones:', error);
    } finally {
      ids.forEach(id => pendingDeleteIdsRef.current.delete(id));
    }
  };

  const handleMenuToggle = () => {
    if (window.innerWidth < 768) {
      setIsMobileOpen(!isMobileOpen);
    } else {
      setIsTabletExpanded(!isTabletExpanded);
    }
  };

  const handleNavItemClick = () => {
    if (window.innerWidth < 768) {
      setIsMobileOpen(false);
    }
  };

  return (
    <div className="layout">
      {/* Sidebar Overlay for Mobile Drawer */}
      <div 
        className={`sidebar-overlay ${isMobileOpen ? 'sidebar-overlay--open' : ''}`} 
        onClick={() => setIsMobileOpen(false)}
      ></div>

      {/* Sidebar */}
      <aside className={`sidebar ${isTabletExpanded ? 'sidebar--expanded' : ''} ${isMobileOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar-logo">
          <span className="sidebar-logo-icon">
            <img src="/gigafit-gym-logo.png" alt="GIGAFIT GYM" className="sidebar-logo-image" />
          </span>
          <div>
            <div className="sidebar-brand">GIGAFIT GYM</div>
            <div className="sidebar-role">Panel Admin</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navGroups.map(group => (
            <div key={group.title} className="sidebar-group">
              <div className="sidebar-group-title">{group.title}</div>
              {group.items.map(item => {
                const IconComponent = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) => `nav-item ${isActive ? 'nav-item--active' : ''}`}
                    onClick={handleNavItemClick}
                  >
                    <span className="nav-icon">
                      <IconComponent size={18} />
                    </span>
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-avatar">
              <img src="/gigafit-gym-logo.png" alt="" className="sidebar-avatar-image" />
            </div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">{user?.name || 'Admin'}</div>
              <div className="sidebar-user-role">{user?.role || 'Administrador'}</div>
            </div>
          </div>
          <button className="logout-btn" onClick={logout} title="Cerrar sesión">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="main">
        <header className="topbar">
          <div className="topbar-left" style={{ flexDirection: 'row', alignItems: 'center' }}>
            <button 
              className="topbar-menu-btn" 
              onClick={handleMenuToggle} 
              title="Menú lateral"
            >
              <Menu size={20} />
            </button>
            <h1 className="topbar-title">{pageTitle}</h1>
          </div>
          <div className="topbar-right">
            {/* Theme Toggle Button */}
            <button 
              className="topbar-action-btn" 
              onClick={toggleTheme} 
              title={isDark ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* Notification Bell */}
            <button
              className="topbar-action-btn admin-notification-button"
              title="Notificaciones"
              onClick={() => {
                setNotificationsOpen(current => !current);
                if (!notificationsOpen) loadNotifications();
              }}
            >
              <Bell size={18} />
              {unreadCount > 0 && <span className="admin-notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </button>

            {notificationsOpen && (
              <AdminNotificationsPopover
                popoverRef={notificationPopoverRef}
                notifications={notifications}
                unreadCount={unreadCount}
                filter={notificationFilter}
                onFilterChange={setNotificationFilter}
                onRefresh={loadNotifications}
                onMarkAllRead={markAllNotificationsAsRead}
                onNotificationClick={handleNotificationClick}
                onRemove={removeNotification}
                onRemoveBulk={removeBulkNotifications}
                onClose={() => setNotificationsOpen(false)}
              />
            )}

          </div>
        </header>
        <main className="content">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
}
