import 'package:flutter_test/flutter_test.dart';
import 'package:pledge360_customer/main.dart';

void main() {
  testWidgets('Pledge360CustomerApp renders cleanly', (WidgetTester tester) async {
    await tester.pumpWidget(const Pledge360CustomerApp());
    expect(find.text('Pledge360 Customer'), findsOneWidget);
  });
}
