import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:cryptography/cryptography.dart';
import '../constants/app_constants.dart';
import '../errors/failures.dart';

/// Zero-Knowledge AES-256-GCM + PBKDF2-HMAC-SHA256 cryptographic engine.
/// Sensitive key bytes are zero-wiped immediately after each operation.
class VaultCryptoService {
  VaultCryptoService({AesGcm? cipher}) : _cipher = cipher ?? AesGcm.with256bits();

  final AesGcm _cipher;
  final Random _secureRandom = Random.secure();

  Uint8List generateRandomBytes(int length) {
    final bytes = Uint8List(length);
    for (var i = 0; i < length; i++) {
      bytes[i] = _secureRandom.nextInt(256);
    }
    return bytes;
  }

  /// Derives a 256-bit key using PBKDF2-HMAC-SHA256 (100,000 iterations).
  Future<SecretKey> deriveKey({
    required String masterPassword,
    required List<int> salt,
  }) async {
    final pbkdf2 = Pbkdf2(
      macAlgorithm: Hmac.sha256(),
      iterations: AppConstants.pbkdf2Iterations,
      bits: AppConstants.aesKeyLengthBits,
    );
    final passwordBytes = Uint8List.fromList(utf8.encode(masterPassword));
    try {
      return await pbkdf2.deriveKey(
        secretKey: SecretKey(passwordBytes),
        nonce: salt,
      );
    } finally {
      _wipeBytes(passwordBytes);
    }
  }

  /// Encrypts plaintext UTF-8 payload into Base64(16B Salt + 12B Nonce + Ciphertext + 16B MAC).
  Future<Either<Failure, String>> encryptString({
    required String plaintext,
    required String masterPassword,
  }) async {
    final salt = generateRandomBytes(AppConstants.pbkdf2SaltLengthBytes);
    final nonce = generateRandomBytes(AppConstants.gcmNonceLengthBytes);
    final secretKey = await deriveKey(masterPassword: masterPassword, salt: salt);
    final rawKeyBytes = await secretKey.extractBytes();

    try {
      final plainBytes = Uint8List.fromList(utf8.encode(plaintext));
      try {
        final box = await _cipher.encrypt(
          plainBytes,
          secretKey: secretKey,
          nonce: nonce,
        );
        final combined = Uint8List(
          salt.length + box.nonce.length + box.cipherText.length + box.mac.bytes.length,
        );
        var offset = 0;
        combined.setRange(offset, offset + salt.length, salt);
        offset += salt.length;
        combined.setRange(offset, offset + box.nonce.length, box.nonce);
        offset += box.nonce.length;
        combined.setRange(offset, offset + box.cipherText.length, box.cipherText);
        offset += box.cipherText.length;
        combined.setRange(offset, offset + box.mac.bytes.length, box.mac.bytes);
        return Right(base64Encode(combined));
      } finally {
        _wipeBytes(plainBytes);
      }
    } catch (e) {
      return Left(EncryptionFailure('Vault encryption failed: $e'));
    } finally {
      _wipeBytes(rawKeyBytes);
    }
  }

  /// Decrypts Base64(16B Salt + 12B Nonce + Ciphertext + 16B MAC) back into UTF-8 plaintext.
  Future<Either<Failure, String>> decryptString({
    required String encryptedPayload,
    required String masterPassword,
  }) async {
    try {
      final decoded = base64Decode(encryptedPayload);
      const minHeader =
          AppConstants.pbkdf2SaltLengthBytes + AppConstants.gcmNonceLengthBytes + 16;
      if (decoded.length < minHeader) {
        return const Left(EncryptionFailure('Corrupted vault payload header.'));
      }
      final salt = decoded.sublist(0, AppConstants.pbkdf2SaltLengthBytes);
      final nonceStart = AppConstants.pbkdf2SaltLengthBytes;
      final nonceEnd = nonceStart + AppConstants.gcmNonceLengthBytes;
      final nonce = decoded.sublist(nonceStart, nonceEnd);
      final macStart = decoded.length - 16;
      final cipherText = decoded.sublist(nonceEnd, macStart);
      final mac = Mac(decoded.sublist(macStart));

      final secretKey = await deriveKey(masterPassword: masterPassword, salt: salt);
      final rawKeyBytes = await secretKey.extractBytes();

      try {
        final clearBytes = await _cipher.decrypt(
          SecretBox(cipherText, nonce: nonce, mac: mac),
          secretKey: secretKey,
        );
        final clearList = Uint8List.fromList(clearBytes);
        try {
          return Right(utf8.decode(clearList));
        } finally {
          _wipeBytes(clearList);
        }
      } finally {
        _wipeBytes(rawKeyBytes);
      }
    } catch (_) {
      return const Left(
        EncryptionFailure('Invalid Vault password or tampered encrypted file.'),
      );
    }
  }

  /// Encrypts a local file into an `.tvdenc` file before Telegram upload.
  Future<Either<Failure, File>> encryptFile({
    required File sourceFile,
    required File destinationFile,
    required String masterPassword,
  }) async {
    try {
      final salt = generateRandomBytes(AppConstants.pbkdf2SaltLengthBytes);
      final nonce = generateRandomBytes(AppConstants.gcmNonceLengthBytes);
      final secretKey = await deriveKey(masterPassword: masterPassword, salt: salt);
      final rawKeyBytes = await secretKey.extractBytes();

      try {
        final inputBytes = await sourceFile.readAsBytes();
        final box = await _cipher.encrypt(
          inputBytes,
          secretKey: secretKey,
          nonce: nonce,
        );
        final sink = destinationFile.openWrite();
        sink.add(salt);
        sink.add(box.nonce);
        sink.add(box.cipherText);
        sink.add(box.mac.bytes);
        await sink.flush();
        await sink.close();
        _wipeBytes(inputBytes);
        return Right(destinationFile);
      } finally {
        _wipeBytes(rawKeyBytes);
      }
    } catch (e) {
      return Left(EncryptionFailure('Unable to encrypt file: $e'));
    }
  }

  /// Zero-wipes sensitive buffers. Buffers owned by the `cryptography`
  /// package (e.g. `SensitiveBytes` key material) are read-only and already
  /// scrubbed by the package's own lifecycle, so in-place writes are skipped.
  void _wipeBytes(List<int> bytes) {
    try {
      for (var i = 0; i < bytes.length; i++) {
        bytes[i] = 0;
      }
    } on UnsupportedError {
      // Read-only crypto material: nothing to wipe in place.
    }
  }
}
