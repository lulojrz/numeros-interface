import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';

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

// Los datos de API son privados y no deben compartirse entre sesiones en una caché local.
registerRoute(
    ({ url, request }) =>
        request.method === 'GET' &&
        rutasApi.some(ruta => url.pathname.startsWith(ruta)),
    new NetworkOnly()
);

// No encolar cambios: una solicitud pendiente podría ejecutarse con otra sesión.
registerRoute(
    ({ request, url }) =>
        ['POST', 'PUT', 'DELETE'].includes(request.method) &&
        rutasApi.some(ruta => url.pathname.startsWith(ruta)),
    new NetworkOnly()
);

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    const eliminarColaAnterior = new Promise(resolve => {
        const request = indexedDB.deleteDatabase('workbox-background-sync');
        request.onsuccess = () => resolve();
        request.onerror = () => {
            console.error('No se pudo borrar la cola offline anterior:', request.error);
            resolve();
        };
        request.onblocked = () => {
            console.warn('La eliminación de la cola offline anterior está bloqueada por otra pestaña.');
            resolve();
        };
    });

    event.waitUntil(Promise.all([
        self.clients.claim(),
        caches.delete('api-cache'),
        eliminarColaAnterior
    ]));
});
