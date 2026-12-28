/* Guarda a aplicação no telefone para abrir sem internet. Mude a versão ao actualizar ficheiros. */
const V = 'amajor-web-1';
const F = ['./', 'index.html', 'app.css', 'tema.js', 'logic.js', 'xlsx.js', 'db.js', 'sync.js', 'regras.js', 'documentos.js', 'app.js', 'bancos.js', 'extras.js', 'saudacao.js', 'permissoes.js', 'novidades.js', 'seguranca.js', 'versao.js', 'atualizar.js', 'melhorias.js', 'online.js', 'planos.js', 'digital.js', 'assina.js', 'ficha.js', 'qr.js', 'codigo.js', 'fidelidade.js', 'web.js', 'web.css', 'lib/zxing.min.js', 'lib/html2canvas.min.js', 'lib/jspdf.umd.min.js', 'man-01.jpg', 'man-02.jpg', 'man-03.jpg', 'man-04.jpg', 'man-05.jpg', 'man-06.jpg', 'man-07.jpg', 'man-08.jpg', 'man-09.jpg', 'man-10.jpg', 'man-11.jpg', 'man-12.jpg', 'man-13.jpg', 'man-14.jpg', 'man-15.jpg', 'man-16.jpg', 'man-17.jpg', 'man-18.jpg', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'logo.gif', 'logo.png', 'ic-mao.png', 'ic-digital.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => {
    /* a leitura por fotografia (ficheiros grandes) fica guardada após o primeiro uso */
    if (n.ok && e.request.url.includes('/lib/ocr/')) { const c = n.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); }
    return n;
  })));
});
