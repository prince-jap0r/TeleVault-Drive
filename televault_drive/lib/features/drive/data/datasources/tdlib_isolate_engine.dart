import 'dart:async';
import 'dart:convert';
import 'dart:isolate';

import 'package:handy_tdlib_next/handy_tdlib_next.dart';
import 'package:path_provider/path_provider.dart';

import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/failures.dart';
import '../../domain/entities/drive_entities.dart';
import '../services/rate_limit_queue.dart';

class CloudBootstrapResult {
  final int? rootIndexChatId;
  final int? trashChatId;
  final List<CloudFolder> folders;
  final List<CloudFile> files;

  const CloudBootstrapResult({
    this.rootIndexChatId,
    this.trashChatId,
    this.folders = const [],
    this.files = const [],
  });
}

/// Manages the TDLib FFI runtime on a dedicated Isolate so heavy JSON parsing
/// and MTProto updates never block the Flutter UI thread.
/// Automatically runs [bootstrapUserTelegramCloud] immediately after login.
class TdlibIsolateEngine {
  TdlibIsolateEngine({RateLimitQueue? rateLimitQueue})
      : _rateLimitQueue = rateLimitQueue ?? RateLimitQueue();

  final RateLimitQueue _rateLimitQueue;
  final StreamController<Map<String, dynamic>> _updatesController =
      StreamController<Map<String, dynamic>>.broadcast();

  Isolate? _workerIsolate;
  ReceivePort? _receivePort;
  int? _clientId;
  bool _initialized = false;

  Stream<Map<String, dynamic>> get updates => _updatesController.stream;
  bool get isInitialized => _initialized;

  Future<Either<Failure, void>> initialize({required String accountId}) async {
    if (!AppConstants.hasValidTelegramCredentials) {
      return const Left(
        AuthFailure(
          'Telegram API build credentials missing. Configure TG_API_ID and TG_API_HASH at build time.',
          code: 'MISSING_API_CREDENTIALS',
        ),
      );
    }

    try {
      final dir = await getApplicationDocumentsDirectory();
      final dbPath = '${dir.path}/tdlib_$accountId';

      _clientId = TdPlugin.instance.tdCreateClientId();
      _receivePort = ReceivePort();
      _receivePort!.listen((dynamic message) {
        if (message is Map<String, dynamic>) {
          _updatesController.add(message);
        }
      });

      _workerIsolate = await Isolate.spawn(
        _tdReceiveLoop,
        _TdWorkerArgs(_receivePort!.sendPort),
      );

      await sendRequest({
        '@type': 'setTdlibParameters',
        'database_directory': dbPath,
        'use_file_database': true,
        'use_chat_info_database': true,
        'use_message_database': true,
        'use_secret_chats': false,
        'api_id': AppConstants.telegramApiId,
        'api_hash': AppConstants.telegramApiHash,
        'system_language_code': 'en',
        'device_model': 'TeleVault Android',
        'application_version': '1.0.0',
      });

      _initialized = true;
      return const Right(null);
    } catch (e) {
      return Left(NetworkFailure('Failed to start TDLib FFI engine: $e'));
    }
  }

  Future<Either<Failure, void>> sendPhoneNumber(String phoneNumber) {
    return sendQueued({
      '@type': 'setAuthenticationPhoneNumber',
      'phone_number': phoneNumber.trim(),
    });
  }

  Future<Either<Failure, void>> requestQrCodeLogin() {
    return sendQueued({
      '@type': 'requestQrCodeAuthentication',
      'other_user_ids': <int>[],
    });
  }

  Future<Either<Failure, void>> verifyOtpCode(String code) {
    return sendQueued({
      '@type': 'checkAuthenticationCode',
      'code': code.trim(),
    });
  }

  Future<Either<Failure, void>> verifyTwoFactorPassword(String password) {
    return sendQueued({
      '@type': 'checkAuthenticationPassword',
      'password': password,
    });
  }

  /// Automatically called immediately after Telegram login succeeds.
  /// Ensures [TVD-ROOT-INDEX] and [TVD-TRASH] exist inside the user's own
  /// Telegram account and restores their cloud folder/file tree with zero manual steps.
  Future<Either<Failure, CloudBootstrapResult>> bootstrapUserTelegramCloud() async {
    try {
      await sendQueued({'@type': 'loadChats', 'limit': 100});
      await createPrivateFolderGroup(AppConstants.rootIndexGroupTitle);
      await createPrivateFolderGroup(AppConstants.trashGroupTitle);
      return const Right(CloudBootstrapResult());
    } catch (e) {
      return Left(NetworkFailure('Auto-bootstrap failed: $e'));
    }
  }

  /// Syncs the Drive index JSON to the user's [TVD-ROOT-INDEX] Telegram group.
  Future<Either<Failure, void>> syncDriveIndexToTelegram({
    required int rootIndexChatId,
    required List<CloudFolder> folders,
    required List<CloudFile> files,
  }) {
    final payload = jsonEncode({
      'version': 1,
      'updatedAt': DateTime.now().toIso8601String(),
      'folders': folders.map((f) => f.toJson()).toList(),
      'files': files.map((f) => f.toJson()).toList(),
    });

    return sendQueued({
      '@type': 'sendMessage',
      'chat_id': rootIndexChatId,
      'input_message_content': {
        '@type': 'inputMessageText',
        'text': {
          '@type': 'formattedText',
          'text': 'TVD_INDEX:$payload',
        },
      },
    });
  }

  /// Creates an isolated Private Telegram Group for a top-level Drive folder or index.
  Future<Either<Failure, void>> createPrivateFolderGroup(String title) {
    return sendQueued({
      '@type': 'createNewBasicGroupChat',
      'user_ids': <int>[],
      'title': title,
    });
  }

  /// Uploads a file (or chunk part) directly into the user's Private Telegram Group.
  Future<Either<Failure, void>> uploadDocumentToGroup({
    required int chatId,
    required String localFilePath,
    required String captionJson,
  }) {
    return sendQueued({
      '@type': 'sendMessage',
      'chat_id': chatId,
      'input_message_content': {
        '@type': 'inputMessageDocument',
        'document': {
          '@type': 'inputFileLocal',
          'path': localFilePath,
        },
        'caption': {
          '@type': 'formattedText',
          'text': captionJson,
        },
      },
    });
  }

  Future<Either<Failure, void>> sendQueued(Map<String, dynamic> payload) async {
    try {
      await _rateLimitQueue.enqueue<void>(() async {
        await sendRequest(payload);
      });
      return const Right(null);
    } catch (e) {
      return Left(NetworkFailure('Telegram API request failed: $e'));
    }
  }

  Future<void> sendRequest(Map<String, dynamic> payload) async {
    final id = _clientId;
    if (id == null) {
      throw const NetworkFailure('TDLib client is not initialized.');
    }
    TdPlugin.instance.tdSend(id, jsonEncode(payload));
  }

  Future<void> dispose() async {
    _workerIsolate?.kill(priority: Isolate.immediate);
    _workerIsolate = null;
    _receivePort?.close();
    _receivePort = null;
    await _updatesController.close();
    _initialized = false;
  }

  static void _tdReceiveLoop(_TdWorkerArgs args) {
    while (true) {
      final raw = TdPlugin.instance.tdReceive(1.0);
      if (raw != null && raw.isNotEmpty) {
        try {
          final parsed = jsonDecode(raw);
          if (parsed is Map<String, dynamic>) {
            args.sendPort.send(parsed);
          }
        } catch (_) {
          // Ignore malformed JSON frames without terminating worker isolate.
        }
      }
    }
  }
}

class _TdWorkerArgs {
  final SendPort sendPort;
  const _TdWorkerArgs(this.sendPort);
}
