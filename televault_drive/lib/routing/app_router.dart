import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/providers/app_providers.dart';
import '../features/auth/domain/entities/telegram_account.dart';
import '../features/auth/presentation/auth_screen.dart';
import '../features/drive/presentation/app_shell.dart';

final routerProvider = Provider<GoRouter>((ref) {
  // The router is created ONCE. Auth-state changes only ask the existing
  // router to re-run its redirect via [refreshListenable]; recreating the
  // GoRouter on every auth emission would remount the whole app and lose
  // in-progress UI state (e.g. QR mode selection, OTP input).
  final refresh = ValueNotifier<int>(0);
  ref.onDispose(refresh.dispose);
  ref.listen(authProvider, (_, __) => refresh.value++);

  return GoRouter(
    initialLocation: '/auth',
    refreshListenable: refresh,
    redirect: (context, state) {
      final authState = ref.read(authProvider);
      final loggedIn = authState.stage == TelegramAuthStage.authenticated;
      final onAuth = state.matchedLocation == '/auth';
      if (!loggedIn && !onAuth) return '/auth';
      if (loggedIn && onAuth) return '/drive';
      return null;
    },
    routes: [
      GoRoute(
        path: '/auth',
        builder: (context, state) => const AuthScreen(),
      ),
      GoRoute(
        path: '/drive',
        builder: (context, state) => const AppShell(),
      ),
    ],
  );
});
