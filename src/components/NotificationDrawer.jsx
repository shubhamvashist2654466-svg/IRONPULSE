import React, { useState, useEffect, useCallback } from 'react';
import { Bell, Flame, Droplet, Dumbbell, Award, Trash2, X, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { notificationAPI } from '../services/api';

const ICON_MAP = {
  streak: { icon: Flame, color: 'text-orange-400', bg: 'bg-orange-500/10' },
  hydration: { icon: Droplet, color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
  workout: { icon: Dumbbell, color: 'text-neon', bg: 'bg-neon/10' },
  community: { icon: Award, color: 'text-yellow-400', bg: 'bg-yellow-500/10' },
};

export default function NotificationDrawer({ isOpen, onClose }) {
  const { isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const { data } = await notificationAPI.getAll();
      setNotifications(data?.data?.notifications || []);
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      fetchNotifications();
    }
  }, [isOpen, isAuthenticated, fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllAsRead = async () => {
    try {
      await notificationAPI.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // Ignore transient error
    }
  };

  const clearAll = async () => {
    try {
      await Promise.all(notifications.map((n) => notificationAPI.remove(n._id)));
      setNotifications([]);
    } catch {
      // Ignore transient error
    }
  };

  const markAsRead = async (id) => {
    try {
      await notificationAPI.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
    } catch {
      // Ignore transient error
    }
  };

  if (!isOpen) return null;

  return (
    <div className="absolute right-0 top-14 w-80 sm:w-96 bg-dark-900 border border-dark-600 rounded-2xl shadow-2xl z-50 overflow-hidden backdrop-blur-xl">
      <div className="flex items-center justify-between px-4 py-3 border-b border-dark-700 bg-dark-850">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-neon" />
          <h3 className="text-sm font-semibold text-white">Notifications</h3>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 text-[11px] font-bold bg-neon text-black rounded-full">
              {unreadCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="text-xs text-zinc-400 hover:text-neon transition-colors"
            >
              Mark all read
            </button>
          )}
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="max-h-[380px] overflow-y-auto divide-y divide-dark-700/50">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-zinc-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-neon" />
            <span>Loading notifications...</span>
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-10 text-center text-zinc-500 text-xs">
            <Bell className="w-6 h-6 mx-auto mb-2 text-zinc-600 opacity-50" />
            No notifications right now.
          </div>
        ) : (
          notifications.map((item) => {
            const style = ICON_MAP[item.type] || ICON_MAP.workout;
            const IconComponent = style.icon;
            return (
              <div
                key={item._id}
                onClick={() => markAsRead(item._id)}
                className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer hover:bg-dark-800 ${
                  !item.isRead ? 'bg-dark-800/40' : ''
                }`}
              >
                <div className={`p-2 rounded-xl shrink-0 ${style.bg}`}>
                  <IconComponent className={`w-4 h-4 ${style.color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <h4 className="text-xs font-semibold text-white truncate">
                      {item.title}
                    </h4>
                    <span className="text-[10px] text-zinc-500 shrink-0">
                      {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ''}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed line-clamp-2">
                    {item.message}
                  </p>
                </div>
                {!item.isRead && (
                  <span className="w-2 h-2 rounded-full bg-neon shrink-0 mt-1.5" />
                )}
              </div>
            );
          })
        )}
      </div>

      {notifications.length > 0 && (
        <div className="p-2.5 border-t border-dark-700 bg-dark-850 flex justify-between items-center text-xs text-zinc-400 px-4">
          <span>{notifications.length} alerts saved</span>
          <button
            onClick={clearAll}
            className="flex items-center gap-1 hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
