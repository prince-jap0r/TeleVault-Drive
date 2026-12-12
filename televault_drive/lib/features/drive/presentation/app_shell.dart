import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/theme/app_theme.dart';
import '../../gallery/presentation/gallery_screen.dart';
import '../../settings/presentation/settings_screen.dart';
import '../../transfers/presentation/transfers_screen.dart';
import '../../vault/presentation/vault_screen.dart';
import 'drive_screen.dart';

class AppShell extends ConsumerStatefulWidget {
  const AppShell({super.key});

  @override
  ConsumerState<AppShell> createState() => _AppShellState();
}

class _AppShellState extends ConsumerState<AppShell> {
  int _selectedIndex = 0;

  static const _screens = <Widget>[
    DriveScreen(),
    TransfersScreen(),
    GalleryScreen(),
    VaultScreen(),
    SettingsScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    final strings = ref.watch(stringsProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: isDark
              ? const [
                  AppTheme.deepNavyCanvas,
                  Color(0xFF08142C),
                  AppTheme.deepNavyCanvas,
                ]
              : const [AppTheme.lightCanvas, Color(0xFFEAF1F8)],
        ),
      ),
      child: Scaffold(
        backgroundColor: Colors.transparent,
        body: IndexedStack(
          index: _selectedIndex,
          children: _screens,
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: (idx) => setState(() => _selectedIndex = idx),
          destinations: [
            NavigationDestination(
              icon: const Icon(Icons.cloud_outlined),
              selectedIcon: const Icon(Icons.cloud_rounded),
              label: strings.navDrive,
            ),
            NavigationDestination(
              icon: const Icon(Icons.swap_vert_circle_outlined),
              selectedIcon: const Icon(Icons.swap_vert_circle_rounded),
              label: strings.navTransfers,
            ),
            NavigationDestination(
              icon: const Icon(Icons.photo_library_outlined),
              selectedIcon: const Icon(Icons.photo_library_rounded),
              label: strings.navGallery,
            ),
            NavigationDestination(
              icon: const Icon(Icons.lock_outline_rounded),
              selectedIcon: const Icon(Icons.lock_rounded),
              label: strings.navVault,
            ),
            NavigationDestination(
              icon: const Icon(Icons.settings_outlined),
              selectedIcon: const Icon(Icons.settings_rounded),
              label: strings.navSettings,
            ),
          ],
        ),
      ),
    );
  }
}
