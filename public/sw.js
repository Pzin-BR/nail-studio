// Service worker de instalação. Não faz cache: o app exige conexão (não funciona offline).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})
