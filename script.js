/**
 * سوق الجملة - نظام الجرد السريع
 * تطبيق احترافي لمسح الباركود والإدخال الصوتي
 */

class ModernInventorySystem {
    constructor() {
        // خصائص النظام
        this.products = JSON.parse(localStorage.getItem('inventory_products') || '[]');
        this.isScanning = false;
        this.isListening = false;
        this.recognition = null;
        this.currentBarcode = '';
        this.currentQuantity = '';
        
        // حد أقصى لطول الباركود
        this.MAX_BARCODE_LENGTH = 16;
        
        // عناصر DOM
        this.initializeElements();
        
        // إعداد النظام
        this.initializeSystem();
        
        // تشغيل الكاميرا تلقائياً
        this.autoStartCamera();
    }

    initializeElements() {
        // عناصر الماسح
        this.scannerViewport = document.getElementById('scannerViewport');
        this.statusIndicator = document.querySelector('.status-indicator span');
        
        // عناصر الصوت
        this.voiceModal = document.getElementById('voiceModal');
        this.voiceStatus = document.getElementById('voiceStatus');
        this.detectedQuantity = document.getElementById('detectedQuantity');
        
        // عناصر المنتجات
        this.productsList = document.getElementById('productsList');
        this.itemCount = document.getElementById('itemCount');
        this.exportBtn = document.getElementById('exportAll');
        this.clearBtn = document.getElementById('clearAll');
        
        // عناصر التأكيد
        this.confirmModal = document.getElementById('confirmModal');
        this.modalTitle = document.getElementById('modalTitle');
        this.modalMessage = document.getElementById('modalMessage');
        this.modalConfirm = document.getElementById('modalConfirm');
        this.modalCancel = document.getElementById('modalCancel');
        
        // عناصر أخرى
        this.toastContainer = document.getElementById('toastContainer');
        this.loadingOverlay = document.getElementById('loadingOverlay');
    }

    initializeSystem() {
        // إعداد التعرف على الصوت
        this.initializeSpeechRecognition();
        
        // ربط الأحداث
        this.bindEvents();
        
        // تحديث العرض
        this.updateProductsList();
        this.updateItemCount();
        
        // إعداد PWA
        this.initializePWA();
    }

    bindEvents() {
        // أزرار الإجراءات
        this.exportBtn.addEventListener('click', () => this.confirmExport());
        this.clearBtn.addEventListener('click', () => this.confirmClearAll());
        
        // نافذة التأكيد
        this.modalConfirm.addEventListener('click', () => this.executeModalAction());
        this.modalCancel.addEventListener('click', () => this.hideModal());
        
        // معالجة الأحداث الخاصة بالموبايل
        this.handleMobileEvents();
    }

    handleMobileEvents() {
        // منع التكبير عند النقر المزدوج
        let lastTouchEnd = 0;
        document.addEventListener('touchend', (event) => {
            const now = Date.now();
            if (now - lastTouchEnd <= 300) {
                event.preventDefault();
            }
            lastTouchEnd = now;
        }, { passive: false });

        // معالجة تغيير اتجاه الشاشة
        window.addEventListener('orientationchange', () => {
            if (this.isScanning) {
                setTimeout(() => {
                    this.restartScanner();
                }, 500);
            }
        });

        // معالجة تغيير حجم النافذة للوحة المفاتيح
        const initialViewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', () => {
                const currentHeight = window.visualViewport.height;
                const diff = initialViewportHeight - currentHeight;
                
                if (diff > 150) { // الكيبورد مفتوح
                    document.body.style.paddingBottom = `${diff}px`;
                } else {
                    document.body.style.paddingBottom = '0';
                }
            });
        }
    }

    autoStartCamera() {
        // تشغيل الكاميرا تلقائياً عند تحميل التطبيق
        setTimeout(() => {
            this.startScanning();
        }, 1000);
    }

    startScanning() {
        if (this.isScanning) return;

        this.showLoading(true);
        this.updateStatus('جاري تشغيل الكاميرا...');

        // إعدادات محسنة للموبايل
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        
        const config = {
            inputStream: {
                name: "Live",
                type: "LiveStream",
                target: this.scannerViewport,
                constraints: {
                    width: isMobile ? { min: 320, ideal: 480, max: 640 } : { ideal: 640 },
                    height: isMobile ? { min: 240, ideal: 320, max: 480 } : { ideal: 480 },
                    facingMode: "environment",
                    aspectRatio: { ideal: 1.5 }
                }
            },
            decoder: {
                readers: [
                    "code_128_reader",
                    "ean_reader", 
                    "ean_8_reader",
                    "code_39_reader",
                    "upc_reader",
                    "upc_e_reader"
                ],
                debug: {
                    drawBoundingBox: false,
                    showFrequency: false,
                    drawScanline: false,
                    showPattern: false
                }
            },
            locator: {
                patchSize: isMobile ? "large" : "medium",
                halfSample: isMobile
            },
            numOfWorkers: isMobile ? 1 : 2,
            frequency: isMobile ? 3 : 5,
            locate: true
        };

        Quagga.init(config, (err) => {
            this.showLoading(false);
            
            if (err) {
                console.error('خطأ في تشغيل الماسح:', err);
                this.showToast('خطأ في تشغيل الكاميرا. تأكد من الأذونات.', 'error');
                this.updateStatus('خطأ في تشغيل الكاميرا');
                return;
            }

            Quagga.start();
            this.isScanning = true;
            this.updateStatus('جاري البحث عن باركود...');

            // تحسين عرض الكاميرا على الموبايل
            setTimeout(() => {
                this.optimizeCameraDisplay(isMobile);
            }, 500);
        });

        // معالج اكتشاف الباركود
        Quagga.onDetected((result) => {
            if (result && result.codeResult && result.codeResult.code) {
                const barcode = result.codeResult.code;
                
                // التحقق من طول الباركود
                if (barcode.length > this.MAX_BARCODE_LENGTH) {
                    this.showToast(`الباركود طويل جداً (الحد الأقصى ${this.MAX_BARCODE_LENGTH} رقم)`, 'warning');
                    return;
                }
                
                this.handleBarcodeDetected(barcode);
            }
        });
    }

    optimizeCameraDisplay(isMobile) {
        const video = this.scannerViewport.querySelector('video');
        const canvas = this.scannerViewport.querySelector('canvas');
        
        if (video) {
            video.style.width = '100%';
            video.style.height = '100%';
            video.style.objectFit = 'cover';
            video.style.borderRadius = '1rem';
        }
        
        if (canvas) {
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.style.objectFit = 'cover';
            canvas.style.borderRadius = '1rem';
            canvas.style.position = 'absolute';
            canvas.style.top = '0';
            canvas.style.left = '0';
        }
    }

    handleBarcodeDetected(barcode) {
        this.currentBarcode = barcode;
        
        // إيقاف الماسح
        this.stopScanning();
        
        // تأثير بصري واهتزاز
        this.provideFeedback();
        
        // إظهار modal الصوت لأخذ الكمية
        this.startVoiceInput();
        
        this.showToast(`تم مسح الباركود: ${barcode}`, 'success');
    }

    provideFeedback() {
        // اهتزاز إذا كان متاحاً
        if (navigator.vibrate) {
            navigator.vibrate([200, 100, 200]);
        }
        
        // تأثير بصري
        this.scannerViewport.style.boxShadow = '0 0 30px #00ff88';
        setTimeout(() => {
            this.scannerViewport.style.boxShadow = '';
        }, 1000);
    }

    stopScanning() {
        if (this.isScanning) {
            Quagga.stop();
            this.isScanning = false;
            this.updateStatus('تم إيقاف الماسح');
        }
    }

    restartScanner() {
        this.stopScanning();
        setTimeout(() => {
            this.startScanning();
        }, 1000);
    }

    // ===== معالجة الصوت =====
    
    initializeSpeechRecognition() {
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            
            // إعدادات محسنة للتعرف على الصوت العربي
            this.recognition.lang = 'ar-SA';
            this.recognition.continuous = false;
            this.recognition.interimResults = false;
            this.recognition.maxAlternatives = 5;
            
            this.setupSpeechEvents();
        } else {
            this.showToast('المتصفح لا يدعم التعرف على الصوت', 'warning');
        }
    }

    setupSpeechEvents() {
        this.recognition.onstart = () => {
            this.isListening = true;
            this.voiceStatus.textContent = 'جاري الاستماع...';
        };

        this.recognition.onresult = (event) => {
            // تجربة جميع البدائل للعثور على رقم
            for (let i = 0; i < event.results[0].length; i++) {
                const transcript = event.results[0][i].transcript;
                console.log(`البديل ${i}: ${transcript}`);
                
                const numbers = this.extractArabicNumbers(transcript);
                if (numbers.length > 0) {
                    this.handleVoiceResult(numbers[0]);
                    return;
                }
            }
            
            // إذا لم يتم العثور على رقم
            this.voiceStatus.textContent = 'لم يتم التعرف على رقم، حاول مرة أخرى';
            setTimeout(() => {
                if (this.isListening) {
                    this.startListening();
                }
            }, 1500);
        };

        this.recognition.onerror = (event) => {
            console.error('خطأ في التعرف على الصوت:', event.error);
            this.voiceStatus.textContent = 'خطأ في التعرف على الصوت';
            
            setTimeout(() => {
                if (this.isListening) {
                    this.startListening();
                }
            }, 2000);
        };

        this.recognition.onend = () => {
            if (this.isListening && !this.currentQuantity) {
                // إعادة المحاولة إذا لم نحصل على كمية
                setTimeout(() => {
                    this.startListening();
                }, 500);
            }
        };
    }

    startVoiceInput() {
        this.currentQuantity = '';
        this.isListening = true;
        this.voiceModal.classList.remove('hidden');
        this.detectedQuantity.textContent = '';
        
        setTimeout(() => {
            this.startListening();
        }, 500);
    }

    startListening() {
        if (this.recognition && this.isListening) {
            try {
                this.recognition.start();
                this.voiceStatus.textContent = 'جاري الاستماع...';
            } catch (error) {
                console.error('خطأ في بدء الاستماع:', error);
                setTimeout(() => {
                    this.startListening();
                }, 1000);
            }
        }
    }

    handleVoiceResult(quantity) {
        this.currentQuantity = quantity;
        this.detectedQuantity.textContent = quantity;
        this.voiceStatus.textContent = `تم التعرف على الكمية: ${quantity}`;
        
        setTimeout(() => {
            this.hideVoiceModal();
            this.addProduct();
        }, 1500);
    }

    hideVoiceModal() {
        this.isListening = false;
        this.voiceModal.classList.add('hidden');
        
        if (this.recognition) {
            try {
                this.recognition.stop();
            } catch (error) {
                // تجاهل الأخطاء عند الإيقاف
            }
        }
    }

    extractArabicNumbers(text) {
        console.log('معالجة النص:', text);
        
        // تحويل الأرقام الهندية العربية
        const arabicNumeralsMap = {
            '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
            '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'
        };
        
        let processedText = text;
        Object.keys(arabicNumeralsMap).forEach(arabicNum => {
            processedText = processedText.replace(new RegExp(arabicNum, 'g'), arabicNumeralsMap[arabicNum]);
        });
        
        // البحث عن الأرقام المباشرة أولاً
        const directNumbers = processedText.match(/\d+/g);
        if (directNumbers && directNumbers.length > 0) {
            console.log('تم العثور على أرقام مباشرة:', directNumbers);
            return directNumbers;
        }
        
        // قاموس شامل للأرقام العربية
        const arabicWordsMap = {
            // الأرقام الأساسية
            'صفر': '0', 'واحد': '1', 'اثنان': '2', 'اثنين': '2', 'ثلاثة': '3',
            'أربعة': '4', 'خمسة': '5', 'ستة': '6', 'سبعة': '7', 'ثمانية': '8', 'تسعة': '9',
            'عشرة': '10', 'عشر': '10',
            
            // تنويعات نطقية
            'وحد': '1', 'واحدة': '1', 'اتنين': '2', 'تنين': '2', 'تلاتة': '3', 'اربعة': '4',
            'خمس': '5', 'ست': '6', 'سبع': '7', 'تمانية': '8', 'تسع': '9',
            
            // العشرات
            'عشرين': '20', 'عشرون': '20', 'ثلاثين': '30', 'ثلاثون': '30',
            'أربعين': '40', 'أربعون': '40', 'خمسين': '50', 'خمسون': '50',
            'ستين': '60', 'ستون': '60', 'سبعين': '70', 'سبعون': '70',
            'ثمانين': '80', 'ثمانون': '80', 'تسعين': '90', 'تسعون': '90',
            
            // المئات
            'مائة': '100', 'مية': '100', 'مئة': '100'
        };
        
        // تنظيف النص
        const cleanText = text.toLowerCase().trim().replace(/[.,;!?]/g, '');
        console.log('النص المنظف:', cleanText);
        
        // البحث عن تطابق تام
        for (const [arabic, english] of Object.entries(arabicWordsMap)) {
            if (cleanText === arabic || cleanText.includes(arabic)) {
                console.log(`تطابق تام: ${arabic} -> ${english}`);
                return [english];
            }
        }
        
        // البحث في الكلمات المنفردة
        const words = cleanText.split(' ');
        for (const word of words) {
            for (const [arabic, english] of Object.entries(arabicWordsMap)) {
                if (word === arabic) {
                    console.log(`تطابق كلمة: ${word} -> ${english}`);
                    return [english];
                }
            }
        }
        
        console.log('لم يتم العثور على أرقام');
        return [];
    }

    // ===== إدارة المنتجات =====
    
    addProduct() {
        if (!this.currentBarcode || !this.currentQuantity) {
            this.showToast('بيانات غير مكتملة', 'error');
            return;
        }

        const product = {
            id: Date.now(),
            barcode: this.currentBarcode,
            quantity: this.currentQuantity,
            timestamp: new Date().toLocaleString('ar-SA', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
            })
        };

        this.products.push(product);
        this.saveProducts();
        this.updateProductsList();
        this.updateItemCount();
        
        this.showToast('تم إضافة المنتج بنجاح', 'success');
        
        // إعادة تعيين البيانات
        this.resetCurrentData();
        
        // إعادة تشغيل الماسح للمنتج التالي
        setTimeout(() => {
            this.startScanning();
        }, 1000);
    }

    removeProduct(id) {
        this.products = this.products.filter(product => product.id !== id);
        this.saveProducts();
        this.updateProductsList();
        this.updateItemCount();
        this.showToast('تم حذف المنتج', 'success');
    }

    resetCurrentData() {
        this.currentBarcode = '';
        this.currentQuantity = '';
    }

    saveProducts() {
        localStorage.setItem('inventory_products', JSON.stringify(this.products));
    }

    updateProductsList() {
        if (this.products.length === 0) {
            this.productsList.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">
                        <i class="fas fa-barcode"></i>
                    </div>
                    <h3>لا توجد منتجات</h3>
                    <p>ابدأ بمسح الباركود لإضافة المنتجات</p>
                </div>
            `;
            return;
        }

        this.productsList.innerHTML = this.products.map((product, index) => `
            <div class="product-item">
                <div class="product-info">
                    <div class="product-barcode">${product.barcode}</div>
                    <div class="product-quantity">الكمية: ${product.quantity}</div>
                </div>
                <div class="product-actions">
                    <button class="btn btn-danger btn-sm" onclick="inventory.removeProduct(${product.id})">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');
    }

    updateItemCount() {
        this.itemCount.textContent = this.products.length;
    }

    // ===== التصدير والحذف =====
    
    confirmExport() {
        if (this.products.length === 0) {
            this.showToast('لا توجد منتجات للتصدير', 'warning');
            return;
        }
        
        this.showModal(
            'تصدير البيانات',
            `هل تريد تصدير جميع المنتجات (${this.products.length} منتج)؟`,
            () => this.exportProducts()
        );
    }

    exportProducts() {
        const csvContent = this.generateCSV();
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        
        if (link.download !== undefined) {
            const url = URL.createObjectURL(blob);
            link.setAttribute('href', url);
            link.setAttribute('download', `جرد_سوق_الجملة_${new Date().toISOString().split('T')[0]}.csv`);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            this.showToast('تم تصدير البيانات بنجاح', 'success');
        } else {
            this.showToast('التصدير غير مدعوم في هذا المتصفح', 'error');
        }
    }

    generateCSV() {
        const headers = ['الرقم', 'الباركود', 'الكمية', 'وقت الإضافة'];
        const rows = this.products.map((product, index) => [
            index + 1,
            product.barcode,
            product.quantity,
            product.timestamp
        ]);
        
        const csvContent = [headers, ...rows]
            .map(row => row.join(','))
            .join('\n');
            
        return '\ufeff' + csvContent; // BOM for UTF-8
    }

    confirmClearAll() {
        if (this.products.length === 0) {
            this.showToast('القائمة فارغة بالفعل', 'warning');
            return;
        }
        
        this.showModal(
            'حذف جميع المنتجات',
            `هل تريد حذف جميع المنتجات (${this.products.length} منتج)؟ هذا الإجراء لا يمكن التراجع عنه.`,
            () => this.clearAllProducts()
        );
    }

    clearAllProducts() {
        this.products = [];
        this.saveProducts();
        this.updateProductsList();
        this.updateItemCount();
        this.showToast('تم حذف جميع المنتجات', 'success');
    }

    // ===== النوافذ المنبثقة =====
    
    showModal(title, message, onConfirm) {
        this.modalTitle.textContent = title;
        this.modalMessage.textContent = message;
        this.modalAction = onConfirm;
        this.confirmModal.classList.remove('hidden');
    }

    hideModal() {
        this.confirmModal.classList.add('hidden');
        this.modalAction = null;
    }

    executeModalAction() {
        if (this.modalAction) {
            this.modalAction();
            this.hideModal();
        }
    }

    // ===== التنبيهات =====
    
    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `modern-toast ${type}`;
        
        const iconMap = {
            success: 'fas fa-check-circle',
            error: 'fas fa-exclamation-circle',
            warning: 'fas fa-exclamation-triangle',
            info: 'fas fa-info-circle'
        };
        
        toast.innerHTML = `
            <i class="toast-icon ${iconMap[type]}"></i>
            <span class="toast-message">${message}</span>
            <button class="toast-close" onclick="this.parentElement.remove()">
                <i class="fas fa-times"></i>
            </button>
        `;
        
        this.toastContainer.appendChild(toast);
        
        // إزالة تلقائية بعد 5 ثواني
        setTimeout(() => {
            if (toast.parentElement) {
                toast.remove();
            }
        }, 5000);
    }

    // ===== واجهة المستخدم =====
    
    updateStatus(status) {
        this.statusIndicator.textContent = status;
    }

    showLoading(show) {
        if (show) {
            this.loadingOverlay.classList.remove('hidden');
        } else {
            this.loadingOverlay.classList.add('hidden');
        }
    }

    // ===== PWA =====
    
    initializePWA() {
        // تسجيل Service Worker
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('/sw.js')
                    .then(registration => {
                        console.log('SW registered: ', registration);
                    })
                    .catch(registrationError => {
                        console.log('SW registration failed: ', registrationError);
                    });
            });
        }

        // معالجة تثبيت التطبيق
        let deferredPrompt;
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            
            // إظهار زر التثبيت
            const installBtn = document.createElement('button');
            installBtn.className = 'btn btn-primary';
            installBtn.innerHTML = '<i class="fas fa-download"></i> تثبيت التطبيق';
            installBtn.onclick = () => {
                deferredPrompt.prompt();
                deferredPrompt.userChoice.then((choiceResult) => {
                    if (choiceResult.outcome === 'accepted') {
                        console.log('تم قبول التثبيت');
                    }
                    deferredPrompt = null;
                    installBtn.remove();
                });
            };
            
            document.querySelector('.header-content').appendChild(installBtn);
        });
    }
}

// تهيئة النظام عند تحميل الصفحة
let inventory;

document.addEventListener('DOMContentLoaded', () => {
    inventory = new ModernInventorySystem();
});

// معالجة الأحداث العامة
window.addEventListener('beforeunload', (e) => {
    if (inventory && inventory.isScanning) {
        inventory.stopScanning();
    }
});

// مساعدات عامة
window.onerror = (message, source, lineno, colno, error) => {
    console.error('خطأ في التطبيق:', { message, source, lineno, colno, error });
    
    if (inventory) {
        inventory.showToast('حدث خطأ غير متوقع', 'error');
    }
};

// دعم وضع عدم الاتصال
window.addEventListener('online', () => {
    if (inventory) {
        inventory.showToast('تم استعادة الاتصال بالإنترنت', 'success');
    }
});

window.addEventListener('offline', () => {
    if (inventory) {
        inventory.showToast('لا يوجد اتصال بالإنترنت، التطبيق يعمل بوضع عدم الاتصال', 'warning');
    }
});

// تحسينات الأداء
if ('requestIdleCallback' in window) {
    requestIdleCallback(() => {
        // تنظيف الذاكرة وتحسين الأداء
        if (inventory) {
            // حفظ البيانات بشكل دوري
            setInterval(() => {
                inventory.saveProducts();
            }, 30000); // كل 30 ثانية
        }
    });
}