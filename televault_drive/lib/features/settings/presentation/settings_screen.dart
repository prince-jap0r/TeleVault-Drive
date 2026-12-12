import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/l10n/app_strings.dart';
import '../../../core/providers/app_providers.dart';
import '../../../core/widgets/glass_components.dart';
import '../../drive/domain/entities/drive_entities.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final auth = ref.watch(authProvider);
    final rules = ref.watch(backupRulesProvider);
    final themeMode = ref.watch(themeModeProvider);
    final lang = ref.watch(languageProvider);
    final strings = ref.watch(stringsProvider);

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(title: Text(strings.navSettings)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  strings.isBn ? 'অ্যাকাউন্ট ও থিম' : 'Account & Appearance',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 12),
                if (auth.activeAccount != null)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const CircleAvatar(child: Icon(Icons.person)),
                    title: Text(auth.activeAccount!.displayName),
                    subtitle: Text(auth.activeAccount!.phoneMasked),
                    trailing: OutlinedButton(
                      onPressed: () =>
                          ref.read(authProvider.notifier).signOut(),
                      child: const Text('Sign Out'),
                    ),
                  ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    strings.isBn ? 'ডার্ক গ্লাস থিম' : 'Deep Navy Dark Mode',
                  ),
                  value: themeMode == ThemeMode.dark,
                  onChanged: (dark) {
                    ref.read(themeModeProvider.notifier).state =
                        dark ? ThemeMode.dark : ThemeMode.light;
                  },
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('বাংলা ভাষা (Bengali UI)'),
                  value: lang == AppLanguage.bn,
                  onChanged: (bn) {
                    ref.read(languageProvider.notifier).state =
                        bn ? AppLanguage.bn : AppLanguage.en;
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          GlassCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  strings.isBn
                      ? 'স্বয়ংক্রিয় ব্যাকআপ নিয়ম'
                      : 'Selective Auto-Backup Rules',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                ...rules.map(
                  (rule) => SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(rule.label),
                    subtitle: Text(
                      '${rule.sourceDirectory} • ${rule.wifiOnly ? 'Wi-Fi Only' : 'Any Network'}',
                    ),
                    value: rule.isEnabled,
                    onChanged: (enabled) {
                      ref.read(backupRulesProvider.notifier).state = [
                        for (final r in rules)
                          if (r.id == rule.id)
                            AutoBackupRule(
                              id: r.id,
                              label: r.label,
                              sourceDirectory: r.sourceDirectory,
                              targetFolderId: r.targetFolderId,
                              wifiOnly: r.wifiOnly,
                              chargingOnly: r.chargingOnly,
                              isEnabled: enabled,
                              lastSyncedAt: r.lastSyncedAt,
                            )
                          else
                            r,
                      ];
                    },
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
