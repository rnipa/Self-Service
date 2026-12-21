/**
 * Compresses an uploaded image file client-side to a safe data URL
 * so logos, static QR codes, and banners stay well within Firestore document limits.
 */
export async function readImageAsSafeDataUrl(
  file: File,
  maxDimension = 720,
  quality = 0.82
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('শুধুমাত্র ছবি ফাইল (PNG, JPG, WebP) নির্বাচন করুন।');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('ছবির আকার ৬ মেগাবাইটের কম হতে হবে।');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি।'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('ছবি লোড করা যায়নি।'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ক্যানভাস প্রস্তুত হয়নি।'));
          return;
        }
        // Keep crisp white background for QR codes
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const output =
          file.type === 'image/png' && width <= 560 && height <= 560
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', quality);
        if (output.length > 380000) {
          resolve(canvas.toDataURL('image/jpeg', 0.65));
        } else {
          resolve(output);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
