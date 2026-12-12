/// Application-wide constants for TeleVault Drive.
/// Telegram API credentials MUST be supplied via --dart-define at build time.
abstract final class AppConstants {
  static const String appName = 'TeleVault Drive';
  static const String rootIndexGroupTitle = '[TVD-ROOT-INDEX]';
  static const String trashGroupTitle = '[TVD-TRASH]';
  static const String folderGroupPrefix = '[TVD] ';

  // Telegram upload thresholds (safe margin below 2 GB and 4 GB hard limits)
  static const int standardMaxChunkBytes = 2093796556; // ~1.95 GiB
  static const int premiumMaxChunkBytes = 4241280204; // ~3.95 GiB
  static const int ioStreamBufferSizeBytes = 1024 * 1024; // 1 MB IO buffer

  static const int maxConcurrentTransfers = 3;
  static const int maxTelegramAccounts = 3;
  static const int trashRetentionDays = 30;

  // Cryptography parameters (OWASP compliant)
  static const int pbkdf2Iterations = 100000;
  static const int aesKeyLengthBits = 256;
  static const int gcmNonceLengthBytes = 12; // 96-bit IV
  static const int pbkdf2SaltLengthBytes = 16; // 128-bit salt

  // Build-time --dart-define secrets (never hardcoded)
  static const int telegramApiId = int.fromEnvironment('TG_API_ID', defaultValue: 0);
  static const String telegramApiHash = String.fromEnvironment('TG_API_HASH', defaultValue: '');

  static bool get hasValidTelegramCredentials =>
      telegramApiId > 0 && telegramApiHash.isNotEmpty;
}
