import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst, NetworkOnly } from 'workbox-strategies';
import { BackgroundSyncPlugin } from 'workbox-background-sync';
import { ExpirationPlugin } from 'workbox-expiration';

// Limpiar cachés de versiones anteriores y precargar assets compilados por Vite
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Rutas de la API
const rutasApi = [
    '/api/',
    '/territorios/',
    '/departamentos/',
    '/manzanas/',
    '/edificios/',
    '/experiencias/',
    '/salidas/',
    '/campanas/',
    '/usuarios/',
    '/reporte/'
];

// 0. Autenticación y sesión SIEMPRE directo a red (nunca cachear /me ni /login)
registerRoute(
    ({ url }) => url.pathname.includes('/auth/') || url.pathname.endsWith('/me'),
    new NetworkOnly()
);

// 1. Caching con respaldo offline para GET (Territorios, Edificios, Números, etc.)
registerRoute(
    ({ url, request }) =>
        request.method === 'GET' &&
        rutasApi.some(ruta => url.pathname.startsWith(ruta)),
    new NetworkFirst({
        cacheName: 'api-cache',
        networkTimeoutSeconds: 4,
        plugins: [
            new ExpirationPlugin({
                maxEntries: 60,
                maxAgeSeconds: 24 * 60 * 60 // 24 horas
            })
        ]
    })
);

// 2. Background Sync para modificaciones offline (POST, PUT, DELETE)
const bgSyncPlugin = new BackgroundSyncPlugin('api-sync-queue', {
    maxRetentionTime: 24 * 60, // Reintentar hasta por 24 horas
});

registerRoute(
    ({ request, url }) =>
        ['POST', 'PUT', 'DELETE'].includes(request.method) &&
        rutasApi.some(ruta => url.pathname.startsWith(ruta)),
    new NetworkOnly({
        plugins: [bgSyncPlugin]
    })
);

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});