import 'package:flutter_test/flutter_test.dart';
import 'package:televault_drive/core/security/vault_crypto_service.dart';

void main() {
  group('VaultCryptoService (AES-256-GCM + PBKDF2)', () {
    final crypto = VaultCryptoService();

    test('encrypts and decrypts string with matching Vault password', () async {
      const secret = 'Bank Recovery Seed & Private Notes 2026';
      final enc = await crypto.encryptString(
        plaintext: secret,
        masterPassword: 'StrongVaultPassword!99',
      );

      final cipherText = enc.fold((l) => fail(l.message), (r) => r);
      expect(cipherText, isNot(contains(secret)));

      final dec = await crypto.decryptString(
        encryptedPayload: cipherText,
        masterPassword: 'StrongVaultPassword!99',
      );
      final plain = dec.fold((l) => fail(l.message), (r) => r);
      expect(plain, secret);
    });

    test('rejects wrong password during AES-256-GCM authentication', () async {
      final enc = await crypto.encryptString(
        plaintext: 'Top Secret',
        masterPassword: 'RightPassword',
      );
      final cipherText = enc.fold((l) => fail(l.message), (r) => r);

      final dec = await crypto.decryptString(
        encryptedPayload: cipherText,
        masterPassword: 'WrongPassword',
      );
      dec.fold(
        (failure) => expect(failure.message, contains('Invalid Vault password')),
        (_) => fail('Decryption must fail with wrong password'),
      );
    });
  });
}
