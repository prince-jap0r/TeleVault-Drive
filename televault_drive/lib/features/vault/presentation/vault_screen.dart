import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/security/biometric_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/glass_components.dart';

class VaultScreen extends ConsumerStatefulWidget {
  const VaultScreen({super.key});

  @override
  ConsumerState<VaultScreen> createState() => _VaultScreenState();
}

class _VaultScreenState extends ConsumerState<VaultScreen>
    with WidgetsBindingObserver {
  final TextEditingController _pinCtrl = TextEditingController();
  final TextEditingController _noteCtrl = TextEditingController();
  String? _statusMessage;
  String? _lastEncryptedPayload;

  /// Captured in initState; dispose() must not use `ref` (Riverpod forbids
  /// touching providers after the element is disposed).
  late final BiometricSecurityService _biometricSecurity;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _biometricSecurity = ref.read(biometricSecurityProvider);
    _biometricSecurity.setScreenProtection(true);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive) {
      // Auto-lock Vault immediately when backgrounded (OWASP requirement).
      ref.read(vaultUnlockedProvider.notifier).state = false;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _biometricSecurity.setScreenProtection(false);
    _pinCtrl.dispose();
    _noteCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final unlocked = ref.watch(vaultUnlockedProvider);
    final strings = ref.watch(stringsProvider);

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        title: Text(strings.navVault),
        actions: [
          if (unlocked)
            IconButton(
              tooltip: 'Lock Vault',
              onPressed: () =>
                  ref.read(vaultUnlockedProvider.notifier).state = false,
              icon: const Icon(Icons.lock_outline_rounded),
            ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: unlocked
            ? ListView(
                children: [
                  GlassCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            const Icon(
                              Icons.enhanced_encryption_rounded,
                              color: AppTheme.emeraldSuccess,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                strings.isBn
                                    ? 'AES-256-GCM জিরো-নলেজ ভল্ট আনলকড (স্ক্রিনশট ব্লক সক্রিয়)'
                                    : 'AES-256-GCM Zero-Knowledge Vault Unlocked (FLAG_SECURE active)',
                                style: Theme.of(context).textTheme.titleSmall,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        TextField(
                          controller: _noteCtrl,
                          maxLines: 3,
                          decoration: InputDecoration(
                            labelText: strings.isBn
                                ? 'এনক্রিপ্ট করার জন্য গোপন নোট বা পাসওয়ার্ড লিখুন'
                                : 'Secret text to encrypt locally before Telegram upload',
                          ),
                        ),
                        const SizedBox(height: 12),
                        FilledButton.icon(
                          onPressed: () async {
                            final res = await ref
                                .read(vaultCryptoProvider)
                                .encryptString(
                                  plaintext: _noteCtrl.text,
                                  masterPassword: _pinCtrl.text.isEmpty
                                      ? '000000'
                                      : _pinCtrl.text,
                                );
                            res.fold(
                              (f) => setState(() => _statusMessage = f.message),
                              (cipher) => setState(() {
                                _lastEncryptedPayload = cipher;
                                _statusMessage = 'Encrypted with AES-256-GCM.';
                              }),
                            );
                          },
                          icon: const Icon(Icons.vpn_key_outlined),
                          label: const Text('Encrypt Locally (AES-256-GCM)'),
                        ),
                        if (_statusMessage != null) ...[
                          const SizedBox(height: 10),
                          Text(_statusMessage!),
                        ],
                        if (_lastEncryptedPayload != null) ...[
                          const SizedBox(height: 8),
                          SelectableText(
                            _lastEncryptedPayload!,
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              )
            : Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 400),
                  child: GlassCard(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Icon(
                          Icons.fingerprint_rounded,
                          size: 56,
                          color: AppTheme.cyanAccent,
                        ),
                        const SizedBox(height: 12),
                        Text(
                          strings.unlockVault,
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: 16),
                        TextField(
                          controller: _pinCtrl,
                          obscureText: true,
                          keyboardType: TextInputType.number,
                          maxLength: 6,
                          decoration: const InputDecoration(
                            labelText: '6-Digit Vault PIN',
                            prefixIcon: Icon(Icons.pin_outlined),
                          ),
                        ),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: () {
                            if (_pinCtrl.text.length == 6) {
                              ref.read(vaultUnlockedProvider.notifier).state =
                                  true;
                            } else {
                              setState(() =>
                                  _statusMessage = 'Enter a 6-digit Vault PIN.');
                            }
                          },
                          child: Text(strings.unlockVault),
                        ),
                        const SizedBox(height: 10),
                        OutlinedButton.icon(
                          onPressed: () async {
                            final ok = await ref
                                .read(biometricSecurityProvider)
                                .authenticateWithBiometrics(
                                  reason: 'Unlock TeleVault Private Vault',
                                );
                            if (ok) {
                              ref.read(vaultUnlockedProvider.notifier).state =
                                  true;
                            }
                          },
                          icon: const Icon(Icons.fingerprint_rounded),
                          label: const Text('Unlock with Biometrics'),
                        ),
                        if (_statusMessage != null) ...[
                          const SizedBox(height: 10),
                          Text(
                            _statusMessage!,
                            textAlign: TextAlign.center,
                            style: const TextStyle(color: AppTheme.coralDanger),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
      ),
    );
  }
}
