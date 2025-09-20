/**
 * Service Worker - سوق الجملة جرد
 * إصدار متقدم لدعم PWA وعمل التطبيق بدون إنترنت
 */

const CACHE_NAME = 'souq-aljumla-inventory-v2.0.0';
const STATIC_CACHE = 'souq-aljumla-static-v2.0.0';
const RUNTIME_CACHE = 'souq-aljumla-runtime-v2.0.0';

// الملفات الأساسية للتطبيق
const STATIC_FILES = [
    '/',
    '/index.html',
    '/styles.css',
    '/mobile-enhancements.css',
    '/script.js',
    '/manifest.json',
    // الخطوط الخارجية
    'https://fonts.googleapis.com/css2?family=Cairo:wght@300;400;600;700;800&family=Tajawal:wght@300;400;500;700;800&display=swap',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css',
    // المكتبات الخارجية
    'https://cdnjs.cloudflare.com/ajax/libs/quagga/0.12.1/quagga.min.js'
];

// الملفات الديناميكية
const RUNTIME_FILES = [
    // أي ملفات يتم طلبها أثناء التشغيل
];

/**
 * تثبيت Service Worker
 */
self.addEventListener('install', (event) => {
    console.log('تثبيت Service Worker - سوق الجملة جرد v2.0.0');
    
    event.waitUntil(
        Promise.all([
            // تخزين الملفات الثابتة
            caches.open(STATIC_CACHE).then((cache) => {
                console.log('تخزين الملفات الثابتة');
                return cache.addAll(STATIC_FILES);
            }),
            // تخزين ملفات وقت التشغيل
            caches.open(RUNTIME_CACHE).then((cache) => {
                console.log('إعداد تخزين وقت التشغيل');
                return cache.addAll(RUNTIME_FILES);
            })
        ]).then(() => {
            console.log('تم تثبيت Service Worker بنجاح');
            // فرض التفعيل الفوري
            return self.skipWaiting();
        }).catch((error) => {
            console.error('خطأ في تثبيت Service Worker:', error);
        })
    );
});

/**
 * تفعيل Service Worker
 */
self.addEventListener('activate', (event) => {
    console.log('تفعيل Service Worker - سوق الجملة جرد v2.0.0');
    
    event.waitUntil(
        Promise.all([
            // حذف التخزين المؤقت القديم
            caches.keys().then((cacheNames) => {
                return Promise.all(
                    cacheNames.map((cacheName) => {
                        if (cacheName !== STATIC_CACHE && 
                            cacheName !== RUNTIME_CACHE && 
                            cacheName !== CACHE_NAME) {
                            console.log('حذف التخزين المؤقت القديم:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            }),
            // السيطرة على جميع النوافذ
            self.clients.claim()
        ]).then(() => {
            console.log('تم تفعيل Service Worker بنجاح');
        }).catch((error) => {
            console.error('خطأ في تفعيل Service Worker:', error);
        })
    );
});

/**
 * اعتراض طلبات الشبكة
 */
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    
    // تجاهل طلبات غير HTTP/HTTPS
    if (!url.protocol.startsWith('http')) {
        return;
    }
    
    // تجاهل طلبات Chrome Extensions
    if (url.protocol === 'chrome-extension:') {
        return;
    }
    
    // تجاهل طلبات التحليلات والإعلانات
    if (url.hostname.includes('google-analytics') || 
        url.hostname.includes('googletagmanager') ||
        url.hostname.includes('doubleclick')) {
        return;
    }
    
    event.respondWith(handleFetchRequest(request));
});

/**
 * معالجة طلبات الشبكة بذكاء
 */
async function handleFetchRequest(request) {
    const url = new URL(request.url);
    
    try {
        // استراتيجية Cache First للملفات الثابتة
        if (STATIC_FILES.some(file => url.pathname.endsWith(file) || url.href === file)) {
            return await cacheFirst(request);
        }
        
        // استراتيجية Network First للصفحة الرئيسية
        if (url.pathname === '/' || url.pathname.endsWith('index.html')) {
            return await networkFirst(request);
        }
        
        // استراتيجية Network First للملفات الديناميكية
        if (request.method === 'GET') {
            return await networkFirst(request);
        }
        
        // للطلبات الأخرى، جرب الشبكة فقط
        return await fetch(request);
        
    } catch (error) {
        console.error('خطأ في معالجة الطلب:', error);
        
        // إرجاع صفحة بديلة في حالة عدم الاتصال
        if (request.mode === 'navigate') {
            return await getOfflinePage();
        }
        
        // إرجاع استجابة فارغة للطلبات الأخرى
        return new Response('', { status: 503, statusText: 'Service Unavailable' });
    }
}

/**
 * استراتيجية Cache First
 * البحث في التخزين المؤقت أولاً، ثم الشبكة
 */
async function cacheFirst(request) {
    const cachedResponse = await caches.match(request);
    
    if (cachedResponse) {
        // تحديث التخزين في الخلفية
        updateCacheInBackground(request);
        return cachedResponse;
    }
    
    // إذا لم توجد في التخزين، اجلبها من الشبكة
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
        // تخزين الاستجابة
        const cache = await caches.open(STATIC_CACHE);
        cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
}

/**
 * استراتيجية Network First
 * الشبكة أولاً، ثم التخزين المؤقت
 */
async function networkFirst(request) {
    try {
        const networkResponse = await fetch(request);
        
        if (networkResponse.ok) {
            // تخزين الاستجابة الجديدة
            const cache = await caches.open(RUNTIME_CACHE);
            cache.put(request, networkResponse.clone());
        }
        
        return networkResponse;
        
    } catch (error) {
        console.log('الشبكة غير متاحة، البحث في التخزين المؤقت');
        
        const cachedResponse = await caches.match(request);
        
        if (cachedResponse) {
            return cachedResponse;
        }
        
        // إذا لم توجد في التخزين المؤقت
        throw error;
    }
}

/**
 * تحديث التخزين في الخلفية
 */
async function updateCacheInBackground(request) {
    try {
        const networkResponse = await fetch(request);
        
        if (networkResponse.ok) {
            const cache = await caches.open(STATIC_CACHE);
            await cache.put(request, networkResponse);
            console.log('تم تحديث التخزين المؤقت في الخلفية');
        }
    } catch (error) {
        console.log('لا يمكن تحديث التخزين في الخلفية');
    }
}

/**
 * الحصول على صفحة عدم الاتصال
 */
async function getOfflinePage() {
    const offlineHTML = `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>سوق الجملة - جرد (وضع عدم الاتصال)</title>
        <style>
            body {
                font-family: 'Cairo', sans-serif;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                display: flex;
                align-items: center;
                justify-content: center;
                min-height: 100vh;
                margin: 0;
                padding: 20px;
                text-align: center;
            }
            .offline-container {
                background: rgba(255, 255, 255, 0.15);
                backdrop-filter: blur(20px);
                border-radius: 20px;
                padding: 3rem;
                max-width: 400px;
                border: 1px solid rgba(255, 255, 255, 0.2);
            }
            .offline-icon {
                font-size: 4rem;
                margin-bottom: 1rem;
                opacity: 0.8;
            }
            h1 {
                font-size: 1.5rem;
                margin-bottom: 1rem;
                font-weight: 700;
            }
            p {
                font-size: 1rem;
                margin-bottom: 2rem;
                opacity: 0.9;
                line-height: 1.6;
            }
            .retry-btn {
                background: rgba(255, 255, 255, 0.2);
                border: 1px solid rgba(255, 255, 255, 0.3);
                color: white;
                padding: 1rem 2rem;
                border-radius: 10px;
                font-size: 1rem;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s ease;
            }
            .retry-btn:hover {
                background: rgba(255, 255, 255, 0.3);
                transform: translateY(-2px);
            }
        </style>
    </head>
    <body>
        <div class="offline-container">
            <div class="offline-icon">📱</div>
            <h1>وضع عدم الاتصال</h1>
            <p>
                لا يوجد اتصال بالإنترنت حالياً.<br>
                يمكنك الاستمرار في استخدام التطبيق<br>
                وسيتم حفظ البيانات محلياً.
            </p>
            <button class="retry-btn" onclick="window.location.reload()">
                إعادة المحاولة
            </button>
        </div>
    </body>
    </html>
    `;
    
    return new Response(offlineHTML, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
}

/**
 * معالجة رسائل من التطبيق الرئيسي
 */
self.addEventListener('message', (event) => {
    const { type, data } = event.data;
    
    switch (type) {
        case 'SKIP_WAITING':
            self.skipWaiting();
            break;
            
        case 'CACHE_URLS':
            if (data && data.urls) {
                cacheUrls(data.urls);
            }
            break;
            
        case 'CLEAR_CACHE':
            clearAllCaches();
            break;
            
        case 'GET_CACHE_INFO':
            getCacheInfo().then(info => {
                event.ports[0].postMessage({ type: 'CACHE_INFO', data: info });
            });
            break;
            
        default:
            console.log('رسالة غير معروفة:', type);
    }
});

/**
 * تخزين مجموعة من الروابط
 */
async function cacheUrls(urls) {
    try {
        const cache = await caches.open(RUNTIME_CACHE);
        await cache.addAll(urls);
        console.log('تم تخزين الروابط:', urls);
    } catch (error) {
        console.error('خطأ في تخزين الروابط:', error);
    }
}

/**
 * مسح جميع التخزين المؤقت
 */
async function clearAllCaches() {
    try {
        const cacheNames = await caches.keys();
        await Promise.all(
            cacheNames.map(cacheName => caches.delete(cacheName))
        );
        console.log('تم مسح جميع التخزين المؤقت');
    } catch (error) {
        console.error('خطأ في مسح التخزين المؤقت:', error);
    }
}

/**
 * الحصول على معلومات التخزين المؤقت
 */
async function getCacheInfo() {
    try {
        const cacheNames = await caches.keys();
        const cacheInfo = {};
        
        for (const cacheName of cacheNames) {
            const cache = await caches.open(cacheName);
            const keys = await cache.keys();
            cacheInfo[cacheName] = keys.length;
        }
        
        return cacheInfo;
    } catch (error) {
        console.error('خطأ في الحصول على معلومات التخزين المؤقت:', error);
        return {};
    }
}

/**
 * معالجة الإشعارات Push
 */
self.addEventListener('push', (event) => {
    if (!event.data) return;
    
    const data = event.data.json();
    const title = data.title || 'سوق الجملة - جرد';
    const options = {
        body: data.body || 'لديك تحديث جديد',
        icon: data.icon || '/icon-192x192.png',
        badge: data.badge || '/icon-192x192.png',
        tag: data.tag || 'default',
        requireInteraction: true,
        actions: [
            {
                action: 'open',
                title: 'فتح التطبيق'
            },
            {
                action: 'close',
                title: 'إغلاق'
            }
        ]
    };
    
    event.waitUntil(
        self.registration.showNotification(title, options)
    );
});

/**
 * معالجة النقر على الإشعارات
 */
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    
    if (event.action === 'open' || !event.action) {
        event.waitUntil(
            clients.openWindow('/')
        );
    }
});

/**
 * معالجة أخطاء Service Worker
 */
self.addEventListener('error', (event) => {
    console.error('خطأ في Service Worker:', event.error);
});

self.addEventListener('unhandledrejection', (event) => {
    console.error('Promise مرفوض في Service Worker:', event.reason);
});

// تسجيل معلومات Service Worker
console.log('Service Worker سوق الجملة - جرد v2.0.0 محمل بنجاح');
console.log('ميزات مدعومة:', {
    'Push Notifications': 'PushManager' in window,
    'Background Sync': 'serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype,
    'Cache API': 'caches' in window,
    'IndexedDB': 'indexedDB' in window
});