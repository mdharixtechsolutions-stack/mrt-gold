import 'package:flutter_test/flutter_test.dart';
import 'package:pledge360_mobile/main.dart';

void main() {
  testWidgets('Pledge360App renders without crashing', (WidgetTester tester) async {
    await tester.pumpWidget(const Pledge360App());
    expect(find.byType(Pledge360App), findsOneWidget);
  });
}
