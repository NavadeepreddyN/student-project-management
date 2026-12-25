import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatRelativeTime } from '../utils/formatters';
import { IconBell, IconLogOut, IconMenu, IconRefresh } from './Icons';
import Logo from './Logo';

export default function AppLayout({ navItems, activeTab, onSelectTab, onRefresh, children }) {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const popoverRef = useRef(null);

  const fetchNotifications = async () => {
    try {
      const data = await apiRequest('/notifications/');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // Quiet fail when polling notifications
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [activeTab]);

  useEffect(() => {
    const handleClick = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const markAllRead = async () => {
    try {
      await apiRequest('/notifications/read-all/', { method: 'POST' });
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // Ignore
    }
  };

  const activeItem = navItems.find((item) => item.id === activeTab);
  const portalLabel = user?.role === 'teacher' ? 'Faculty Portal' : 'Student Portal';

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <Logo />
        </div>

        <div className="sidebar-role-pill">
          <span>Workspace</span>
          <strong>{user?.role === 'teacher' ? 'Faculty' : 'Student'}</strong>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          <div className="sidebar-section-label">Navigation</div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => {
                  onSelectTab(item.id);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={16} />
                <span>{item.label}</span>
                {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-avatar">{user?.initials || 'KL'}</div>
            <div className="user-chip-meta">
              <div className="user-chip-name">{user?.full_name}</div>
              <div className="user-chip-id">
                ID {user?.university_id} · {user?.department}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm btn-block"
            onClick={logout}
          >
            <IconLogOut size={14} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Open menu"
            >
              <IconMenu size={18} />
            </button>
            <div className="breadcrumb">
              <span>{portalLabel}</span>
              <span className="breadcrumb-sep">/</span>
              <span className="breadcrumb-current">{activeItem?.label || 'Overview'}</span>
            </div>
          </div>

          <div className="topbar-right">
            {onRefresh && (
              <button
                type="button"
                className="icon-btn"
                onClick={onRefresh}
                title="Refresh workspace data"
                aria-label="Refresh workspace data"
              >
                <IconRefresh size={15} />
              </button>
            )}

            <div className="popover-anchor" ref={popoverRef}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  if (!notifOpen) fetchNotifications();
                }}
                aria-label="Notifications"
              >
                <IconBell size={15} />
                {unreadCount > 0 && <span className="notif-dot" />}
              </button>

              {notifOpen && (
                <div className="popover-menu fade-in">
                  <div className="popover-header">
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ fontSize: 11.5, color: 'var(--accent-steel-hover)' }}
                        onClick={markAllRead}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="notif-list">
                    {notifications.length === 0 ? (
                      <div style={{ padding: '26px 16px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`notif-item ${!n.is_read ? 'unread' : ''}`}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>{n.title}</strong>
                            <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', flexShrink: 0 }}>
                              {formatRelativeTime(n.created_at)}
                            </span>
                          </div>
                          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="page-content fade-in">{children}</main>
      </div>
    </div>
  );
}
