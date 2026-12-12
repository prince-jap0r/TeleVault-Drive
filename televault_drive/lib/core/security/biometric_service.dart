import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';

/// Handles hardware-backed token storage, biometric verification, and FLAG_SECURE screen guard.
class BiometricSecurityService {
  BiometricSecurityService({
    LocalAuthentication? localAuth,
    FlutterSecureStorage? secureStorage,
  })  : _localAuth = localAuth ?? LocalAuthentication(),
        _secureStorage = secureStorage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
            );

  static const MethodChannel _securityChannel =
      MethodChannel('com.televault.drive/security');

  static const String _vaultPinKey = 'tvd_vault_pin_hash';
  static const String _biometricEnabledKey = 'tvd_biometric_enabled';

  final LocalAuthentication _localAuth;
  final FlutterSecureStorage _secureStorage;

  Future<bool> isBiometricAvailable() async {
    try {
      final canCheck = await _localAuth.canCheckBiometrics;
      final supported = await _localAuth.isDeviceSupported();
      return canCheck && supported;
    } on PlatformException {
      return false;
    }
  }

  Future<bool> authenticateWithBiometrics({required String reason}) async {
    try {
      final available = await isBiometricAvailable();
      if (!available) return false;
      return await _localAuth.authenticate(
        localizedReason: reason,
        options: const AuthenticationOptions(
          stickyAuth: true,
          biometricOnly: false,
        ),
      );
    } on PlatformException {
      return false;
    }
  }

  Future<void> saveVaultPinHash(String pinHash) async {
    await _secureStorage.write(key: _vaultPinKey, value: pinHash);
  }

  Future<String?> readVaultPinHash() => _secureStorage.read(key: _vaultPinKey);

  Future<void> setBiometricEnabled(bool enabled) async {
    await _secureStorage.write(
      key: _biometricEnabledKey,
      value: enabled ? 'true' : 'false',
    );
  }

  Future<bool> isBiometricEnabled() async {
    final val = await _secureStorage.read(key: _biometricEnabledKey);
    return val == 'true';
  }

  Future<void> saveAccountSessionSecret(String accountId, String payload) async {
    await _secureStorage.write(key: 'tvd_session_$accountId', value: payload);
  }

  Future<String?> readAccountSessionSecret(String accountId) {
    return _secureStorage.read(key: 'tvd_session_$accountId');
  }

  Future<void> clearAllSecrets() => _secureStorage.deleteAll();

  /// Enables Android FLAG_SECURE so screenshots & screen recordings are blocked inside Vault.
  Future<void> setScreenProtection(bool enabled) async {
    try {
      await _securityChannel.invokeMethod<bool>(
        enabled ? 'enableSecureScreen' : 'disableSecureScreen',
      );
    } on MissingPluginException {
      // Safe no-op during headless unit/widget tests or non-Android targets.
    } on PlatformException {
      // Fail silently without crashing UI.
    }
  }
}
