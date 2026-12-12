/// Typed failure hierarchy used across Domain and Presentation layers.
sealed class Failure implements Exception {
  final String message;
  final String? code;

  const Failure(this.message, {this.code});

  @override
  String toString() => 'Failure(code: $code, message: $message)';
}

final class NetworkFailure extends Failure {
  const NetworkFailure(super.message, {super.code});
}

final class FloodWaitFailure extends Failure {
  final int waitSeconds;

  const FloodWaitFailure(
    this.waitSeconds, {
    String? message,
  }) : super(
          message ?? 'Telegram rate limit active. Auto-resuming in ${waitSeconds + 1}s.',
          code: 'FLOOD_WAIT_$waitSeconds',
        );
}

final class AuthFailure extends Failure {
  const AuthFailure(super.message, {super.code});
}

final class EncryptionFailure extends Failure {
  const EncryptionFailure(super.message, {super.code});
}

final class StorageFailure extends Failure {
  const StorageFailure(super.message, {super.code});
}

/// Minimal functional Either type to enforce explicit error handling without external packages.
sealed class Either<L, R> {
  const Either();

  T fold<T>(T Function(L left) onLeft, T Function(R right) onRight);
}

final class Left<L, R> extends Either<L, R> {
  final L value;
  const Left(this.value);

  @override
  T fold<T>(T Function(L left) onLeft, T Function(R right) onRight) => onLeft(value);
}

final class Right<L, R> extends Either<L, R> {
  final R value;
  const Right(this.value);

  @override
  T fold<T>(T Function(L left) onLeft, T Function(R right) onRight) => onRight(value);
}
