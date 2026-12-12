enum AppLanguage { en, bn }

class AppStrings {
  final AppLanguage language;
  const AppStrings(this.language);

  bool get isBn => language == AppLanguage.bn;

  String get appTitle => 'TeleVault Drive';
  String get tagline => isBn
      ? 'সীমাহীন ও এনক্রিপ্টেড টেলিগ্রাম ক্লাউড ড্রাইভ'
      : 'Unlimited Zero-Knowledge Telegram Cloud Drive';

  String get navDrive => isBn ? 'ড্রাইভ' : 'Drive';
  String get navTransfers => isBn ? 'ট্রান্সফার' : 'Transfers';
  String get navGallery => isBn ? 'গ্যালারি' : 'Gallery';
  String get navVault => isBn ? 'ভল্ট' : 'Vault';
  String get navSettings => isBn ? 'সেটিংস' : 'Settings';

  String get loginWithPhone => isBn ? 'ফোন ও OTP দিয়ে লগইন' : 'Phone + OTP Login';
  String get loginWithQr => isBn ? 'QR কোড স্ক্যান লগইন' : 'Scan QR Code Login';
  String get sendOtp => isBn ? 'OTP কোড পাঠান' : 'Send Verification Code';
  String get verifyOtp => isBn ? 'কোড যাচাই করুন' : 'Verify & Sign In';
  String get unlockVault => isBn ? 'প্রাইভেট ভল্ট খুলুন' : 'Unlock Private Vault';
  String get retry => isBn ? 'আবার চেষ্টা করুন' : 'Retry';
  String get emptyDrive => isBn
      ? 'এই ফোল্ডারে এখনো কোনো ফাইল নেই। প্রথম ফাইল আপলোড করুন।'
      : 'This folder is empty. Upload a file or create a sub-folder.';
  String get floodWaitNotice => isBn
      ? 'টেলিগ্রাম রেট-লিমিট এড়াতে কিউ স্বয়ংক্রিয়ভাবে অপেক্ষা করছে'
      : 'Rate-Limit Queue paused cleanly for Telegram FLOOD_WAIT';
}
