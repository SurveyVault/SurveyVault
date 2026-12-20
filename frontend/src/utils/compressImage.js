import imageCompression from 'browser-image-compression';

export async function compressImageFile(file) {
  if (!file || !String(file.type || '').startsWith('image/')) return file;
  try {
    return await imageCompression(file, {
      maxSizeMB: 0.8,
      maxWidthOrHeight: 1600,
      useWebWorker: true,
    });
  } catch (error) {
    console.error('Image compression failed', error);
    return file;
  }
}