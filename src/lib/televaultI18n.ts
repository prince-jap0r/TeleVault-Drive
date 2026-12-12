import type { Language } from '../types/televault';

export function getStrings(lang: Language) {
  const bn = lang === 'bn';
  return {
    appName: 'TeleVault Drive',
    tagline: bn
      ? 'সীমাহীন ও এনক্রিপ্টেড টেলিগ্রাম ক্লাউড স্টোরেজ'
      : 'Unlimited Zero-Knowledge Telegram Cloud Drive',
    nav: {
      drive: bn ? 'ড্রাইভ' : 'Drive',
      transfers: bn ? 'ট্রান্সফার' : 'Transfers',
      gallery: bn ? 'গ্যালারি' : 'Gallery',
      vault: bn ? 'ভল্ট' : 'Vault',
      settings: bn ? 'সেটিংস' : 'Settings',
    },
    auth: {
      phoneTab: bn ? 'ফোন ও OTP' : 'Phone + OTP',
      qrTab: bn ? 'QR কোড' : 'Scan QR',
      phonePlaceholder: '+880 1711-000084',
      sendOtp: bn ? 'OTP কোড পাঠান' : 'Send Telegram Code',
      otpLabel: bn ? '৫-সংখ্যার টেলিগ্রাম কোড' : '5-Digit Telegram OTP',
      twoFaLabel: bn ? '2FA ক্লাউড পাসওয়ার্ড (ঐচ্ছিক)' : '2FA Cloud Password (Optional)',
      verify: bn ? 'যাচাই করে প্রবেশ করুন' : 'Verify & Open Drive',
      qrHint: bn
        ? 'আপনার ফোনের Telegram > Settings > Devices > Link Desktop Device থেকে স্ক্যান করুন।'
        : 'Scan from Telegram > Settings > Devices > Link Desktop Device.',
      confirmQr: bn ? 'QR সেশন নিশ্চিত করুন' : 'Confirm Linked QR Session',
      zeroServerNote: bn
        ? 'জিরো-সার্ভার প্রাইভেসি: কোনো ফাইল বা কী তৃতীয় পক্ষের সার্ভারে পাঠানো হয় না।'
        : 'Zero-Server Privacy: Files and encryption keys never leave your device unencrypted.',
    },
    drive: {
      searchPlaceholder: bn
        ? 'অফলাইন SQLite ইনডেক্সে ফাইল খুঁজুন...'
        : 'Instant offline search across folders & files...',
      newFolder: bn ? 'নতুন ফোল্ডার' : 'New Folder',
      uploadFile: bn ? 'ফাইল আপলোড' : 'Upload File',
      trashTitle: bn ? '৩০-দিনের রিসাইকেল বিন' : '30-Day Recycle Bin',
      emptyFolder: bn
        ? 'এই ফোল্ডারটি খালি। যেকোনো ফাইল আপলোড করে ক্লাউড চাংকিং ও SHA-256 যাচাই করুন।'
        : 'This folder is empty. Upload any file to test real SHA-256 hashing & chunking.',
      restore: bn ? 'পুনরুদ্ধার' : 'Restore',
      deleteForever: bn ? 'স্থায়ীভাবে মুছুন' : 'Delete Forever',
      moveToTrash: bn ? 'ট্র্যাশে পাঠান' : 'Move to Trash',
      rootLabel: bn ? 'রুট ড্রাইভ' : 'Root Drive',
    },
    vault: {
      lockedTitle: bn ? 'জিরো-নলেজ AES-256-GCM ভল্ট' : 'Zero-Knowledge AES-256-GCM Vault',
      pinLabel: bn ? '৬-সংখ্যার ভল্ট পিন দিন' : 'Enter 6-Digit Vault PIN',
      unlockBtn: bn ? 'ভল্ট আনলক করুন' : 'Unlock Vault',
      biometricBtn: bn ? 'বায়োমেট্রিক আনলক' : 'Biometric Unlock',
      lockNow: bn ? 'লক করুন' : 'Lock Vault',
      encryptNoteLabel: bn
        ? 'সুরক্ষিত নোট বা পাসওয়ার্ড লিখুন (ব্রাউজারেই AES-256-GCM এনক্রিপ্ট হবে)'
        : 'Secret note or credentials (encrypted locally with PBKDF2 + AES-256-GCM)',
      encryptBtn: bn ? 'এনক্রিপ্ট ও সেভ করুন' : 'Encrypt & Save to Vault',
      decryptBtn: bn ? 'ডিক্রিপ্ট দেখুন' : 'Decrypt',
    },
  };
}
