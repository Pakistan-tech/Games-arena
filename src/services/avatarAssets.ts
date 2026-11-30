import avatarCoralChamp from '../assets/images/avatar_coral_champ_1795159043928.jpg';
import avatarEmeraldSage from '../assets/images/avatar_emerald_sage_1795159043285.jpg';
import avatarShadowViper from '../assets/images/avatar_shadow_viper_1795159043576.jpg';

export interface PresetAvatar {
  id: string;
  label: string;
  src: string;
}

export const PRESET_AVATARS: PresetAvatar[] = [
  { id: 'coral', label: 'Coral Striker', src: avatarCoralChamp },
  { id: 'emerald', label: 'Emerald Sage', src: avatarEmeraldSage },
  { id: 'shadow', label: 'Shadow Viper', src: avatarShadowViper }
];

export const DEFAULT_AVATAR_URL = avatarCoralChamp;

/**
 * Resize and compress a user-selected phone image into a clean square JPEG data URL (< 45 KB)
 * safe for Firestore rules and offline caching without broken remote URLs.
 */
export function compressUploadedAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file (PNG, JPG, WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
      img.onload = () => {
        const size = 112;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas image processor unavailable.'));
          return;
        }
        const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const sx = Math.max(0, ((img.naturalWidth || img.width) - minSide) / 2);
        const sy = Math.max(0, ((img.naturalHeight || img.height) - minSide) / 2);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 58000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
