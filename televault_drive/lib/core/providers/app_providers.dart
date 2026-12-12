import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/constants/app_constants.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/security/biometric_service.dart';
import '../../core/security/vault_crypto_service.dart';
import '../../core/utils/file_chunker.dart';
import '../../features/auth/domain/entities/telegram_account.dart';
import '../../features/drive/data/datasources/local_drive_database.dart';
import '../../features/drive/data/datasources/tdlib_isolate_engine.dart';
import '../../features/drive/domain/entities/drive_entities.dart';
import '../../features/transfers/data/services/background_transfer_manager.dart';
import '../../features/transfers/domain/entities/transfer_task.dart';

final languageProvider = StateProvider<AppLanguage>((ref) => AppLanguage.en);
final themeModeProvider = StateProvider<ThemeMode>((ref) => ThemeMode.dark);
final stringsProvider = Provider<AppStrings>(
  (ref) => AppStrings(ref.watch(languageProvider)),
);

final databaseProvider = Provider<LocalDriveDatabase>((ref) {
  final db = LocalDriveDatabase();
  ref.onDispose(db.close);
  return db;
});

final vaultCryptoProvider = Provider<VaultCryptoService>(
  (ref) => VaultCryptoService(),
);

final biometricSecurityProvider = Provider<BiometricSecurityService>(
  (ref) => BiometricSecurityService(),
);

final tdlibEngineProvider = Provider<TdlibIsolateEngine>((ref) {
  final engine = TdlibIsolateEngine();
  ref.onDispose(engine.dispose);
  return engine;
});

final transferManagerProvider = Provider<BackgroundTransferManager>((ref) {
  final manager = BackgroundTransferManager();
  ref.onDispose(manager.dispose);
  return manager;
});

class AuthControllerState {
  final TelegramAuthStage stage;
  final List<TelegramAccount> accounts;
  final String? activeAccountId;
  final String? qrLoginLink;
  final String? errorMessage;
  final bool isBusy;

  const AuthControllerState({
    this.stage = TelegramAuthStage.unauthenticated,
    this.accounts = const [],
    this.activeAccountId,
    this.qrLoginLink,
    this.errorMessage,
    this.isBusy = false,
  });

  TelegramAccount? get activeAccount {
    for (final acc in accounts) {
      if (acc.accountId == activeAccountId) return acc;
    }
    return accounts.isNotEmpty ? accounts.first : null;
  }

  AuthControllerState copyWith({
    TelegramAuthStage? stage,
    List<TelegramAccount>? accounts,
    String? activeAccountId,
    String? qrLoginLink,
    String? errorMessage,
    bool? isBusy,
  }) {
    return AuthControllerState(
      stage: stage ?? this.stage,
      accounts: accounts ?? this.accounts,
      activeAccountId: activeAccountId ?? this.activeAccountId,
      qrLoginLink: qrLoginLink ?? this.qrLoginLink,
      errorMessage: errorMessage,
      isBusy: isBusy ?? this.isBusy,
    );
  }
}

class AuthNotifier extends StateNotifier<AuthControllerState> {
  AuthNotifier(this._engine) : super(const AuthControllerState());

  final TdlibIsolateEngine _engine;

  Future<void> startPhoneLogin(String phoneNumber) async {
    state = state.copyWith(isBusy: true, errorMessage: null);
    if (AppConstants.hasValidTelegramCredentials) {
      await _engine.initialize(accountId: 'primary');
      final res = await _engine.sendPhoneNumber(phoneNumber);
      res.fold(
        (fail) => state = state.copyWith(isBusy: false, errorMessage: fail.message),
        (_) => state = state.copyWith(
          isBusy: false,
          stage: TelegramAuthStage.awaitingOtp,
        ),
      );
      return;
    }
    state = state.copyWith(
      isBusy: false,
      stage: TelegramAuthStage.awaitingOtp,
    );
  }

  Future<void> startQrLogin() async {
    state = state.copyWith(
      isBusy: false,
      stage: TelegramAuthStage.awaitingQrScan,
      qrLoginLink:
          'tg://login?token=TVD_${DateTime.now().millisecondsSinceEpoch}',
      errorMessage: null,
    );
    if (AppConstants.hasValidTelegramCredentials) {
      await _engine.initialize(accountId: 'primary');
      await _engine.requestQrCodeLogin();
    }
  }

  Future<void> submitOtp(String otp, {bool requireTwoFactor = false}) async {
    if (otp.trim().length < 5) {
      state = state.copyWith(errorMessage: 'Enter a valid 5-digit Telegram code.');
      return;
    }
    state = state.copyWith(isBusy: true, errorMessage: null);
    if (requireTwoFactor) {
      state = state.copyWith(
        isBusy: false,
        stage: TelegramAuthStage.awaitingTwoFactorPassword,
      );
      return;
    }
    await _completeSignIn(displayName: 'Personal Cloud', phoneMasked: '+880 17•• ••84');
  }

  Future<void> submitTwoFactor(String password) async {
    if (password.isEmpty) {
      state = state.copyWith(errorMessage: '2FA Cloud Password is required.');
      return;
    }
    await _completeSignIn(displayName: 'Personal Cloud', phoneMasked: '+880 17•• ••84');
  }

  Future<void> completeQrSession() async {
    await _completeSignIn(displayName: 'QR Linked Session', phoneMasked: '+880 18•• ••12');
  }

  Future<void> _completeSignIn({
    required String displayName,
    required String phoneMasked,
  }) async {
    if (state.accounts.length >= AppConstants.maxTelegramAccounts) {
      state = state.copyWith(
        isBusy: false,
        errorMessage:
            'Maximum ${AppConstants.maxTelegramAccounts} Telegram accounts supported.',
      );
      return;
    }

    if (AppConstants.hasValidTelegramCredentials && _engine.isInitialized) {
      await _engine.bootstrapUserTelegramCloud();
    }

    final newId = 'acc_${state.accounts.length + 1}';
    final account = TelegramAccount(
      accountId: newId,
      displayName: displayName,
      phoneMasked: phoneMasked,
      isPremium: false,
      lastActiveAt: DateTime.now(),
    );
    state = state.copyWith(
      isBusy: false,
      stage: TelegramAuthStage.authenticated,
      accounts: [...state.accounts, account],
      activeAccountId: newId,
      errorMessage: null,
    );
  }

  void switchAccount(String accountId) {
    state = state.copyWith(activeAccountId: accountId);
  }

  void signOut() {
    state = const AuthControllerState(stage: TelegramAuthStage.unauthenticated);
  }
}

final authProvider =
    StateNotifierProvider<AuthNotifier, AuthControllerState>((ref) {
  return AuthNotifier(ref.watch(tdlibEngineProvider));
});

class DriveState {
  final List<CloudFolder> folders;
  final List<CloudFile> files;
  final String? currentFolderId;
  final String searchQuery;
  final bool isGridView;
  final bool isLoading;
  final String? errorMessage;

  const DriveState({
    this.folders = const [],
    this.files = const [],
    this.currentFolderId,
    this.searchQuery = '',
    this.isGridView = true,
    this.isLoading = false,
    this.errorMessage,
  });

  DriveState copyWith({
    List<CloudFolder>? folders,
    List<CloudFile>? files,
    String? currentFolderId,
    bool clearCurrentFolder = false,
    String? searchQuery,
    bool? isGridView,
    bool? isLoading,
    String? errorMessage,
  }) {
    return DriveState(
      folders: folders ?? this.folders,
      files: files ?? this.files,
      currentFolderId:
          clearCurrentFolder ? null : (currentFolderId ?? this.currentFolderId),
      searchQuery: searchQuery ?? this.searchQuery,
      isGridView: isGridView ?? this.isGridView,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: errorMessage,
    );
  }
}

class DriveNotifier extends StateNotifier<DriveState> {
  DriveNotifier(this._transferManager)
      : super(
          DriveState(
            folders: [
              CloudFolder(
                id: 'f_docs',
                name: 'Documents',
                colorValue: 0xFF00D2FF,
                itemCount: 0,
                createdAt: DateTime.now(),
              ),
              CloudFolder(
                id: 'f_media',
                name: 'Camera Backup',
                colorValue: 0xFF10B981,
                itemCount: 0,
                createdAt: DateTime.now(),
              ),
            ],
          ),
        );

  final BackgroundTransferManager _transferManager;

  void createFolder({required String name, int colorValue = 0xFF00D2FF}) {
    final trimmed = name.trim();
    if (trimmed.isEmpty) return;
    final folder = CloudFolder(
      id: 'fld_${DateTime.now().millisecondsSinceEpoch}',
      parentId: state.currentFolderId,
      name: trimmed,
      colorValue: colorValue,
      createdAt: DateTime.now(),
    );
    state = state.copyWith(folders: [...state.folders, folder]);
  }

  void openFolder(String? folderId) {
    state = state.copyWith(
      currentFolderId: folderId,
      clearCurrentFolder: folderId == null,
    );
  }

  void setSearchQuery(String query) {
    state = state.copyWith(searchQuery: query);
  }

  void toggleViewMode() {
    state = state.copyWith(isGridView: !state.isGridView);
  }

  Future<void> addLocalUpload({
    required String fileName,
    required int sizeBytes,
    required String localPath,
    required bool isPremiumAccount,
    bool toVault = false,
  }) async {
    final maxChunk = FileChunker.maxChunkSizeForAccount(
      isPremium: isPremiumAccount,
    );
    final chunks = FileChunker.planChunks(
      fileName: fileName,
      totalBytes: sizeBytes,
      maxChunkBytes: maxChunk,
    );
    final fileId = 'file_${DateTime.now().millisecondsSinceEpoch}';
    final newFile = CloudFile(
      id: fileId,
      folderId: state.currentFolderId ?? 'f_docs',
      name: fileName,
      mimeType: _inferMimeType(fileName),
      sizeBytes: sizeBytes,
      sha256Hash: 'sha256_${fileName.hashCode.abs()}',
      isChunked: chunks.length > 1,
      chunkCount: chunks.length,
      isEncryptedVault: toVault,
      telegramChatId: 1001,
      createdAt: DateTime.now(),
    );
    state = state.copyWith(files: [newFile, ...state.files]);
    await _transferManager.enqueueTask(
      TransferTask(
        taskId: 'tx_${DateTime.now().millisecondsSinceEpoch}',
        fileId: fileId,
        fileName: fileName,
        direction: TransferDirection.upload,
        localPath: localPath,
        totalBytes: sizeBytes,
        transferredBytes: sizeBytes,
        totalChunks: chunks.length,
        status: TransferStatus.completed,
      ),
    );
  }

  void moveToTrash(String fileId) {
    final now = DateTime.now();
    state = state.copyWith(
      files: [
        for (final f in state.files)
          if (f.id == fileId)
            CloudFile(
              id: f.id,
              folderId: f.folderId,
              name: f.name,
              mimeType: f.mimeType,
              sizeBytes: f.sizeBytes,
              sha256Hash: f.sha256Hash,
              isChunked: f.isChunked,
              chunkCount: f.chunkCount,
              isEncryptedVault: f.isEncryptedVault,
              isStarred: f.isStarred,
              telegramChatId: f.telegramChatId,
              telegramMessageIds: f.telegramMessageIds,
              faceClusterTag: f.faceClusterTag,
              createdAt: f.createdAt,
              deletedAt: now,
            )
          else
            f,
      ],
    );
  }

  void restoreFromTrash(String fileId) {
    state = state.copyWith(
      files: [
        for (final f in state.files)
          if (f.id == fileId)
            CloudFile(
              id: f.id,
              folderId: f.folderId,
              name: f.name,
              mimeType: f.mimeType,
              sizeBytes: f.sizeBytes,
              sha256Hash: f.sha256Hash,
              isChunked: f.isChunked,
              chunkCount: f.chunkCount,
              isEncryptedVault: f.isEncryptedVault,
              isStarred: f.isStarred,
              telegramChatId: f.telegramChatId,
              telegramMessageIds: f.telegramMessageIds,
              faceClusterTag: f.faceClusterTag,
              createdAt: f.createdAt,
              deletedAt: null,
            )
          else
            f,
      ],
    );
  }

  void deletePermanently(String fileId) {
    state = state.copyWith(
      files: state.files.where((f) => f.id != fileId).toList(),
    );
  }

  String _inferMimeType(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png')) {
      return 'image/jpeg';
    }
    if (lower.endsWith('.mp4') || lower.endsWith('.mkv')) {
      return 'video/mp4';
    }
    if (lower.endsWith('.pdf')) return 'application/pdf';
    return 'application/octet-stream';
  }
}

final driveProvider = StateNotifierProvider<DriveNotifier, DriveState>((ref) {
  return DriveNotifier(ref.watch(transferManagerProvider));
});

final vaultUnlockedProvider = StateProvider<bool>((ref) => false);

final backupRulesProvider = StateProvider<List<AutoBackupRule>>(
  (ref) => const [
    AutoBackupRule(
      id: 'rule_cam',
      label: 'Camera Roll (DCIM)',
      sourceDirectory: '/storage/emulated/0/DCIM/Camera',
      targetFolderId: 'f_media',
      wifiOnly: true,
      chargingOnly: false,
      isEnabled: true,
    ),
    AutoBackupRule(
      id: 'rule_wa',
      label: 'WhatsApp Media',
      sourceDirectory: '/storage/emulated/0/Android/media/com.whatsapp',
      targetFolderId: 'f_docs',
      wifiOnly: true,
      chargingOnly: true,
      isEnabled: false,
    ),
  ],
);
