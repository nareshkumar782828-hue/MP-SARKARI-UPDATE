/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyBIQcjVOMJxsJH4FUXrz6sZfNV6grBTCtY',
  authDomain: 'mp-sarkari-update-b627c.firebaseapp.com',
  projectId: 'mp-sarkari-update-b627c',
  storageBucket: 'mp-sarkari-update-b627c.firebasestorage.app',
  messagingSenderId: '474660561875',
  appId: '1:474660561875:web:01e9f3e44efbffd9638526',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || 'MP SARKARI UPDATE Alert';
  const body =
    payload?.notification?.body ||
    'New official government notification detected in Notification Center.';
  const targetUrl =
    payload?.fcmOptions?.link ||
    payload?.data?.url ||
    '/admin/notification-center';

  self.registration.showNotification(title, {
    body,
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    data: { url: targetUrl },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/admin/notification-center';

  event.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.includes('/admin') && 'focus' in client) {
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
