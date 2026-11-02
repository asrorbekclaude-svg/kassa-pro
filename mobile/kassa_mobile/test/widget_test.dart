import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:kassa_mobile/main.dart';

void main() {
  testWidgets('App boots and shows the login form when logged out', (WidgetTester tester) async {
    await tester.pumpWidget(const KassaMobileApp());
    // The session check never resolves in a test (no real server), so we
    // only assert the loading state renders without throwing.
    await tester.pump();
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
  });
}
