import 'package:flutter_test/flutter_test.dart';
import 'package:televault_drive/features/drive/data/services/rate_limit_queue.dart';

void main() {
  group('RateLimitQueue', () {
    test('parses FLOOD_WAIT_X and pauses X + 1 seconds before retrying', () async {
      final recordedDelays = <Duration>[];
      final queue = RateLimitQueue(
        delayFn: (d) async => recordedDelays.add(d),
      );

      var attempts = 0;
      final result = await queue.enqueue<String>(() async {
        attempts++;
        if (attempts == 1) {
          throw Exception('RPC_ERROR: FLOOD_WAIT_14');
        }
        return 'UPLOAD_OK';
      });

      expect(result, 'UPLOAD_OK');
      expect(attempts, 2);
      expect(recordedDelays, [const Duration(seconds: 15)]);
    });
  });
}
