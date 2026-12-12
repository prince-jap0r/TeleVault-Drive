import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:televault_drive/main.dart';

void main() {
  testWidgets('Auth screen renders dual Phone OTP & QR login options', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: TeleVaultDriveApp()));
    await tester.pumpAndSettle();

    expect(find.text('TeleVault Drive'), findsOneWidget);
    expect(find.text('Phone + OTP Login'), findsOneWidget);
    expect(find.text('Scan QR Code Login'), findsOneWidget);

    await tester.tap(find.text('Scan QR Code Login'));
    await tester.pumpAndSettle();
    expect(find.text('Confirm Linked QR Session'), findsOneWidget);

    await tester.tap(find.text('Confirm Linked QR Session'));
    await tester.pumpAndSettle();
    expect(find.byType(NavigationBar), findsOneWidget);
  });
}
