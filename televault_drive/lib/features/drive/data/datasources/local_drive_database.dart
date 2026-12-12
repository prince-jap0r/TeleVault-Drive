import 'dart:convert';
import 'dart:io';

import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import '../../domain/entities/drive_entities.dart';

part 'local_drive_database.g.dart';

class FoldersTable extends Table {
  TextColumn get id => text()();
  TextColumn get parentId => text().nullable()();
  IntColumn get telegramChatId => integer().nullable()();
  TextColumn get name => text()();
  IntColumn get colorValue => integer().withDefault(const Constant(0xFF00D2FF))();
  TextColumn get iconKey => text().withDefault(const Constant('folder'))();
  DateTimeColumn get createdAt => dateTime()();
  DateTimeColumn get deletedAt => dateTime().nullable()();

  @override
  Set<Column<Object>> get primaryKey => {id};
}

class FilesTable extends Table {
  TextColumn get id => text()();
  TextColumn get folderId => text()();
  TextColumn get name => text()();
  TextColumn get mimeType => text()();
  IntColumn get sizeBytes => integer()();
  TextColumn get sha256Hash => text()();
  BoolColumn get isChunked => boolean().withDefault(const Constant(false))();
  IntColumn get chunkCount => integer().withDefault(const Constant(1))();
  BoolColumn get isEncryptedVault =>
      boolean().withDefault(const Constant(false))();
  BoolColumn get isStarred => boolean().withDefault(const Constant(false))();
  IntColumn get telegramChatId => integer()();
  TextColumn get telegramMessageIdsJson => text().withDefault(const Constant('[]'))();
  TextColumn get faceClusterTag => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();
  DateTimeColumn get deletedAt => dateTime().nullable()();

  @override
  Set<Column<Object>> get primaryKey => {id};
}

class TransfersTable extends Table {
  TextColumn get taskId => text()();
  TextColumn get fileId => text()();
  TextColumn get fileName => text()();
  TextColumn get direction => text()();
  TextColumn get localPath => text()();
  IntColumn get totalBytes => integer()();
  IntColumn get transferredBytes => integer().withDefault(const Constant(0))();
  IntColumn get currentChunkIndex => integer().withDefault(const Constant(0))();
  IntColumn get totalChunks => integer().withDefault(const Constant(1))();
  TextColumn get status => text()();
  IntColumn get retryCount => integer().withDefault(const Constant(0))();

  @override
  Set<Column<Object>> get primaryKey => {taskId};
}

class BackupRulesTable extends Table {
  TextColumn get id => text()();
  TextColumn get label => text()();
  TextColumn get sourceDirectory => text()();
  TextColumn get targetFolderId => text()();
  BoolColumn get wifiOnly => boolean().withDefault(const Constant(true))();
  BoolColumn get chargingOnly => boolean().withDefault(const Constant(false))();
  BoolColumn get isEnabled => boolean().withDefault(const Constant(false))();
  DateTimeColumn get lastSyncedAt => dateTime().nullable()();

  @override
  Set<Column<Object>> get primaryKey => {id};
}

@DriftDatabase(
  tables: [FoldersTable, FilesTable, TransfersTable, BackupRulesTable],
)
class LocalDriveDatabase extends _$LocalDriveDatabase {
  LocalDriveDatabase([QueryExecutor? executor])
      : super(executor ?? _openDefaultConnection());

  @override
  int get schemaVersion => 1;

  static LazyDatabase _openDefaultConnection() {
    return LazyDatabase(() async {
      final dir = await getApplicationDocumentsDirectory();
      final file = File(p.join(dir.path, 'televault_index.sqlite'));
      return NativeDatabase.createInBackground(file);
    });
  }

  Future<void> upsertFolder(CloudFolder folder) {
    return into(foldersTable).insertOnConflictUpdate(
      FoldersTableCompanion.insert(
        id: folder.id,
        parentId: Value(folder.parentId),
        telegramChatId: Value(folder.telegramChatId),
        name: folder.name,
        colorValue: Value(folder.colorValue),
        iconKey: Value(folder.iconKey),
        createdAt: folder.createdAt,
        deletedAt: Value(folder.deletedAt),
      ),
    );
  }

  Future<void> upsertFile(CloudFile file) {
    return into(filesTable).insertOnConflictUpdate(
      FilesTableCompanion.insert(
        id: file.id,
        folderId: file.folderId,
        name: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        sha256Hash: file.sha256Hash,
        isChunked: Value(file.isChunked),
        chunkCount: Value(file.chunkCount),
        isEncryptedVault: Value(file.isEncryptedVault),
        isStarred: Value(file.isStarred),
        telegramChatId: file.telegramChatId,
        telegramMessageIdsJson: Value(jsonEncode(file.telegramMessageIds)),
        faceClusterTag: Value(file.faceClusterTag),
        createdAt: file.createdAt,
        deletedAt: Value(file.deletedAt),
      ),
    );
  }

  /// Instant offline search across filename, mimeType, and cluster tags.
  Future<List<CloudFile>> searchFilesOffline(String query) async {
    final normalized = '%${query.trim().toLowerCase()}%';
    final rows = await (select(filesTable)
          ..where(
            (tbl) =>
                tbl.deletedAt.isNull() &
                (tbl.name.lower().like(normalized) |
                    tbl.mimeType.lower().like(normalized)),
          ))
        .get();
    return rows.map(_mapFile).toList();
  }

  /// Finds duplicate cloud files sharing identical SHA-256 hashes.
  Future<Map<String, List<CloudFile>>> findDuplicateGroups() async {
    final rows = await (select(filesTable)
          ..where((tbl) => tbl.deletedAt.isNull()))
        .get();
    final grouped = <String, List<CloudFile>>{};
    for (final row in rows) {
      if (row.sha256Hash.isEmpty) continue;
      grouped.putIfAbsent(row.sha256Hash, () => []).add(_mapFile(row));
    }
    grouped.removeWhere((_, list) => list.length < 2);
    return grouped;
  }

  /// Purges items whose 30-day Trash retention window has expired.
  Future<int> purgeExpiredTrash(DateTime now, {int retentionDays = 30}) {
    final cutoff = now.subtract(Duration(days: retentionDays));
    return (delete(filesTable)
          ..where((tbl) => tbl.deletedAt.isSmallerThanValue(cutoff)))
        .go();
  }

  CloudFile _mapFile(FilesTableData row) {
    final ids = (jsonDecode(row.telegramMessageIdsJson) as List<dynamic>)
        .map((e) => e as int)
        .toList();
    return CloudFile(
      id: row.id,
      folderId: row.folderId,
      name: row.name,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      sha256Hash: row.sha256Hash,
      isChunked: row.isChunked,
      chunkCount: row.chunkCount,
      isEncryptedVault: row.isEncryptedVault,
      isStarred: row.isStarred,
      telegramChatId: row.telegramChatId,
      telegramMessageIds: ids,
      faceClusterTag: row.faceClusterTag,
      createdAt: row.createdAt,
      deletedAt: row.deletedAt,
    );
  }
}
