class CloudFolder {
  final String id;
  final String? parentId;
  final int? telegramChatId;
  final String name;
  final int colorValue;
  final String iconKey;
  final int itemCount;
  final DateTime createdAt;
  final DateTime? deletedAt;

  const CloudFolder({
    required this.id,
    this.parentId,
    this.telegramChatId,
    required this.name,
    required this.colorValue,
    this.iconKey = 'folder',
    this.itemCount = 0,
    required this.createdAt,
    this.deletedAt,
  });

  bool get isDeleted => deletedAt != null;

  Map<String, dynamic> toJson() => {
        'id': id,
        'parentId': parentId,
        'telegramChatId': telegramChatId,
        'name': name,
        'colorValue': colorValue,
        'iconKey': iconKey,
        'itemCount': itemCount,
        'createdAt': createdAt.toIso8601String(),
        'deletedAt': deletedAt?.toIso8601String(),
      };

  factory CloudFolder.fromJson(Map<String, dynamic> json) => CloudFolder(
        id: json['id'] as String,
        parentId: json['parentId'] as String?,
        telegramChatId: json['telegramChatId'] as int?,
        name: json['name'] as String,
        colorValue: json['colorValue'] as int? ?? 0xFF00D2FF,
        iconKey: json['iconKey'] as String? ?? 'folder',
        itemCount: json['itemCount'] as int? ?? 0,
        createdAt: DateTime.parse(json['createdAt'] as String),
        deletedAt: json['deletedAt'] != null
            ? DateTime.parse(json['deletedAt'] as String)
            : null,
      );
}

class CloudFile {
  final String id;
  final String folderId;
  final String name;
  final String mimeType;
  final int sizeBytes;
  final String sha256Hash;
  final bool isChunked;
  final int chunkCount;
  final bool isEncryptedVault;
  final bool isStarred;
  final int telegramChatId;
  final List<int> telegramMessageIds;
  final String? faceClusterTag;
  final DateTime createdAt;
  final DateTime? deletedAt;

  const CloudFile({
    required this.id,
    required this.folderId,
    required this.name,
    required this.mimeType,
    required this.sizeBytes,
    required this.sha256Hash,
    this.isChunked = false,
    this.chunkCount = 1,
    this.isEncryptedVault = false,
    this.isStarred = false,
    required this.telegramChatId,
    this.telegramMessageIds = const [],
    this.faceClusterTag,
    required this.createdAt,
    this.deletedAt,
  });

  bool get isDeleted => deletedAt != null;
  bool get isMedia =>
      mimeType.startsWith('image/') || mimeType.startsWith('video/');

  int daysRemainingInTrash(DateTime now, {int retentionDays = 30}) {
    final deleted = deletedAt;
    if (deleted == null) return retentionDays;
    final elapsed = now.difference(deleted).inDays;
    final left = retentionDays - elapsed;
    return left < 0 ? 0 : left;
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'folderId': folderId,
        'name': name,
        'mimeType': mimeType,
        'sizeBytes': sizeBytes,
        'sha256Hash': sha256Hash,
        'isChunked': isChunked,
        'chunkCount': chunkCount,
        'isEncryptedVault': isEncryptedVault,
        'isStarred': isStarred,
        'telegramChatId': telegramChatId,
        'telegramMessageIds': telegramMessageIds,
        'faceClusterTag': faceClusterTag,
        'createdAt': createdAt.toIso8601String(),
        'deletedAt': deletedAt?.toIso8601String(),
      };

  factory CloudFile.fromJson(Map<String, dynamic> json) => CloudFile(
        id: json['id'] as String,
        folderId: json['folderId'] as String,
        name: json['name'] as String,
        mimeType: json['mimeType'] as String? ?? 'application/octet-stream',
        sizeBytes: json['sizeBytes'] as int? ?? 0,
        sha256Hash: json['sha256Hash'] as String? ?? '',
        isChunked: json['isChunked'] as bool? ?? false,
        chunkCount: json['chunkCount'] as int? ?? 1,
        isEncryptedVault: json['isEncryptedVault'] as bool? ?? false,
        isStarred: json['isStarred'] as bool? ?? false,
        telegramChatId: json['telegramChatId'] as int? ?? 0,
        telegramMessageIds: (json['telegramMessageIds'] as List<dynamic>? ?? [])
            .map((e) => e as int)
            .toList(),
        faceClusterTag: json['faceClusterTag'] as String?,
        createdAt: DateTime.parse(json['createdAt'] as String),
        deletedAt: json['deletedAt'] != null
            ? DateTime.parse(json['deletedAt'] as String)
            : null,
      );
}

class AutoBackupRule {
  final String id;
  final String label;
  final String sourceDirectory;
  final String targetFolderId;
  final bool wifiOnly;
  final bool chargingOnly;
  final bool isEnabled;
  final DateTime? lastSyncedAt;

  const AutoBackupRule({
    required this.id,
    required this.label,
    required this.sourceDirectory,
    required this.targetFolderId,
    this.wifiOnly = true,
    this.chargingOnly = false,
    this.isEnabled = false,
    this.lastSyncedAt,
  });
}
