import 'dart:async';
import 'dart:collection';

import '../../../../core/errors/failures.dart';

typedef QueuedOperation<T> = Future<T> Function();

class _QueueEntry<T> {
  final QueuedOperation<T> operation;
  final Completer<T> completer;

  _QueueEntry(this.operation, this.completer);
}

/// Centralized Telegram Rate-Limit Queue.
/// Intercepts FLOOD_WAIT_X errors, pauses the dispatcher for X + 1 seconds,
/// and resumes queued operations automatically without dropping tasks.
class RateLimitQueue {
  RateLimitQueue({
    Future<void> Function(Duration duration)? delayFn,
    this.onFloodWaitChanged,
  }) : _delayFn = delayFn ?? Future<void>.delayed;

  final Future<void> Function(Duration duration) _delayFn;
  final void Function(int? remainingSeconds)? onFloodWaitChanged;

  final Queue<_QueueEntry<dynamic>> _pending = Queue<_QueueEntry<dynamic>>();
  bool _isDraining = false;

  int get pendingCount => _pending.length;

  /// Parses Telegram error messages such as "FLOOD_WAIT_14" or "Too Many Requests: retry after 14".
  static int? parseFloodWaitSeconds(Object error) {
    final text = error.toString();
    final floodMatch = RegExp(r'FLOOD_WAIT_(\d+)').firstMatch(text);
    if (floodMatch != null) {
      return int.tryParse(floodMatch.group(1) ?? '');
    }
    final retryMatch = RegExp(r'retry after (\d+)', caseSensitive: false).firstMatch(text);
    if (retryMatch != null) {
      return int.tryParse(retryMatch.group(1) ?? '');
    }
    return null;
  }

  Future<T> enqueue<T>(QueuedOperation<T> operation) {
    final completer = Completer<T>();
    _pending.add(_QueueEntry<T>(operation, completer));
    if (!_isDraining) {
      unawaited(_drain());
    }
    return completer.future;
  }

  Future<void> _drain() async {
    _isDraining = true;
    try {
      while (_pending.isNotEmpty) {
        final entry = _pending.first;
        try {
          final result = await entry.operation();
          _pending.removeFirst();
          entry.completer.complete(result);
        } catch (err, st) {
          final waitSeconds = err is FloodWaitFailure
              ? err.waitSeconds
              : parseFloodWaitSeconds(err);

          if (waitSeconds != null && waitSeconds >= 0) {
            final pauseSeconds = waitSeconds + 1;
            onFloodWaitChanged?.call(pauseSeconds);
            await _delayFn(Duration(seconds: pauseSeconds));
            onFloodWaitChanged?.call(null);
            // Retry the exact same entry on next loop iteration without removing it.
            continue;
          }

          _pending.removeFirst();
          entry.completer.completeError(err, st);
        }
      }
    } finally {
      _isDraining = false;
    }
  }
}
