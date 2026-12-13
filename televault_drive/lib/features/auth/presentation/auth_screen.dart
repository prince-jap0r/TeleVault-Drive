import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../core/l10n/app_strings.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/glass_components.dart';
import '../domain/entities/telegram_account.dart';

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final TextEditingController _phoneCtrl = TextEditingController();
  final TextEditingController _otpCtrl = TextEditingController();
  final TextEditingController _twoFactorCtrl = TextEditingController();
  bool _useQrMode = false;

  @override
  void dispose() {
    _phoneCtrl.dispose();
    _otpCtrl.dispose();
    _twoFactorCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);
    final strings = ref.watch(stringsProvider);
    final lang = ref.watch(languageProvider);

    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              AppTheme.deepNavyCanvas,
              Color(0xFF0A1935),
              Color(0xFF071126),
            ],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        // Expanded so the title ellipsizes instead of
                        // overflowing on narrow (360dp) screens.
                        Expanded(
                          child: Row(
                            children: [
                              Container(
                                width: 44,
                                height: 44,
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(14),
                                  color: AppTheme.cyanAccent
                                      .withValues(alpha: 0.16),
                                  border: Border.all(
                                    color: AppTheme.cyanAccent
                                        .withValues(alpha: 0.45),
                                  ),
                                ),
                                child: const Icon(
                                  Icons.shield_outlined,
                                  color: AppTheme.cyanAccent,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Flexible(
                                child: Text(
                                  strings.appTitle,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: Theme.of(context)
                                      .textTheme
                                      .titleLarge
                                      ?.copyWith(
                                        fontWeight: FontWeight.w800,
                                        color: Colors.white,
                                      ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        OutlinedButton(
                          onPressed: () {
                            ref.read(languageProvider.notifier).state =
                                lang == AppLanguage.en
                                    ? AppLanguage.bn
                                    : AppLanguage.en;
                          },
                          child: Text(lang == AppLanguage.en ? 'বাংলা' : 'EN'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Text(
                      strings.tagline,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                            color: Colors.white70,
                          ),
                    ),
                    const SizedBox(height: 24),
                    GlassCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          SegmentedButton<bool>(
                            segments: [
                              ButtonSegment(
                                value: false,
                                icon: const Icon(Icons.sms_outlined),
                                label: Text(strings.loginWithPhone),
                              ),
                              ButtonSegment(
                                value: true,
                                icon: const Icon(Icons.qr_code_2_rounded),
                                label: Text(strings.loginWithQr),
                              ),
                            ],
                            selected: {_useQrMode},
                            onSelectionChanged: (selection) {
                              final qr = selection.first;
                              setState(() => _useQrMode = qr);
                              if (qr) {
                                ref.read(authProvider.notifier).startQrLogin();
                              }
                            },
                          ),
                          const SizedBox(height: 20),
                          if (auth.errorMessage != null) ...[
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: AppTheme.coralDanger.withValues(alpha: 0.15),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Text(
                                auth.errorMessage!,
                                style: const TextStyle(color: AppTheme.coralDanger),
                              ),
                            ),
                            const SizedBox(height: 16),
                          ],
                          if (_useQrMode) ...[
                            Center(
                              child: Container(
                                padding: const EdgeInsets.all(16),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(18),
                                ),
                                child: QrImageView(
                                  data: auth.qrLoginLink ?? 'tg://login?token=tvd',
                                  size: 180,
                                ),
                              ),
                            ),
                            const SizedBox(height: 16),
                            Text(
                              strings.isBn
                                  ? 'অন্য ডিভাইসের Telegram > Settings > Devices > Link Desktop Device থেকে স্ক্যান করুন।'
                                  : 'Scan via Telegram > Settings > Devices > Link Desktop Device.',
                              textAlign: TextAlign.center,
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                            const SizedBox(height: 16),
                            FilledButton.icon(
                              onPressed: auth.isBusy
                                  ? null
                                  : () => ref
                                      .read(authProvider.notifier)
                                      .completeQrSession(),
                              icon: const Icon(Icons.verified_user_outlined),
                              label: Text(strings.isBn
                                  ? 'QR সেশন নিশ্চিত করুন'
                                  : 'Confirm Linked QR Session'),
                            ),
                          ] else if (auth.stage ==
                              TelegramAuthStage.awaitingOtp) ...[
                            TextField(
                              controller: _otpCtrl,
                              keyboardType: TextInputType.number,
                              decoration: InputDecoration(
                                labelText: strings.isBn
                                    ? '৫-সংখ্যার টেলিগ্রাম OTP কোড'
                                    : '5-Digit Telegram OTP Code',
                                prefixIcon: const Icon(Icons.pin_outlined),
                              ),
                            ),
                            const SizedBox(height: 16),
                            FilledButton(
                              onPressed: auth.isBusy
                                  ? null
                                  : () => ref
                                      .read(authProvider.notifier)
                                      .submitOtp(_otpCtrl.text),
                              child: Text(strings.verifyOtp),
                            ),
                          ] else if (auth.stage ==
                              TelegramAuthStage.awaitingTwoFactorPassword) ...[
                            TextField(
                              controller: _twoFactorCtrl,
                              obscureText: true,
                              decoration: InputDecoration(
                                labelText: strings.isBn
                                    ? 'টেলিগ্রাম 2FA ক্লাউড পাসওয়ার্ড'
                                    : 'Telegram 2FA Cloud Password',
                                prefixIcon: const Icon(Icons.lock_outline),
                              ),
                            ),
                            const SizedBox(height: 16),
                            FilledButton(
                              onPressed: auth.isBusy
                                  ? null
                                  : () => ref
                                      .read(authProvider.notifier)
                                      .submitTwoFactor(_twoFactorCtrl.text),
                              child: Text(strings.verifyOtp),
                            ),
                          ] else ...[
                            TextField(
                              controller: _phoneCtrl,
                              keyboardType: TextInputType.phone,
                              decoration: InputDecoration(
                                labelText: strings.isBn
                                    ? 'ফোন নম্বর (+880...)'
                                    : 'Phone Number (+880...)',
                                prefixIcon: const Icon(Icons.phone_outlined),
                              ),
                            ),
                            const SizedBox(height: 16),
                            FilledButton(
                              onPressed: auth.isBusy
                                  ? null
                                  : () => ref
                                      .read(authProvider.notifier)
                                      .startPhoneLogin(_phoneCtrl.text),
                              child: Text(strings.sendOtp),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
