import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/file_chunker.dart';
import '../../../core/widgets/glass_components.dart';
import '../domain/entities/drive_entities.dart';

class DriveScreen extends ConsumerStatefulWidget {
  const DriveScreen({super.key});

  @override
  ConsumerState<DriveScreen> createState() => _DriveScreenState();
}

class _DriveScreenState extends ConsumerState<DriveScreen> {
  bool _showTrash = false;

  @override
  Widget build(BuildContext context) {
    final drive = ref.watch(driveProvider);
    final auth = ref.watch(authProvider);
    final strings = ref.watch(stringsProvider);

    final activeFolders = drive.folders
        .where((f) => !f.isDeleted && f.parentId == drive.currentFolderId)
        .toList();

    final query = drive.searchQuery.trim().toLowerCase();
    final visibleFiles = drive.files.where((f) {
      if (_showTrash) return f.isDeleted;
      if (f.isDeleted || f.isEncryptedVault) return false;
      if (query.isNotEmpty) {
        return f.name.toLowerCase().contains(query);
      }
      if (drive.currentFolderId != null) {
        return f.folderId == drive.currentFolderId;
      }
      return true;
    }).toList();

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        title: Text(_showTrash
            ? (strings.isBn ? '৩০-দিনের ট্র্যাশ' : '30-Day Recycle Bin')
            : strings.appTitle),
        actions: [
          IconButton(
            tooltip: strings.isBn ? 'ট্র্যাশ দেখুন' : 'Recycle Bin',
            onPressed: () => setState(() => _showTrash = !_showTrash),
            icon: Icon(
              _showTrash ? Icons.folder_open_rounded : Icons.delete_outline_rounded,
            ),
          ),
          IconButton(
            tooltip: 'Toggle Grid/List',
            onPressed: () => ref.read(driveProvider.notifier).toggleViewMode(),
            icon: Icon(
              drive.isGridView
                  ? Icons.view_list_rounded
                  : Icons.grid_view_rounded,
            ),
          ),
        ],
      ),
      floatingActionButton: _showTrash
          ? null
          : FloatingActionButton.extended(
              backgroundColor: AppTheme.cyanAccent,
              foregroundColor: const Color(0xFF041322),
              onPressed: () async {
                final picked = await FilePicker.platform.pickFiles();
                if (picked == null || picked.files.isEmpty) return;
                final item = picked.files.first;
                await ref.read(driveProvider.notifier).addLocalUpload(
                      fileName: item.name,
                      sizeBytes: item.size,
                      localPath: item.path ?? '',
                      isPremiumAccount: auth.activeAccount?.isPremium ?? false,
                    );
              },
              icon: const Icon(Icons.cloud_upload_outlined),
              label: Text(strings.isBn ? 'আপলোড' : 'Upload'),
            ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 100),
        children: [
          TextField(
            onChanged: (v) =>
                ref.read(driveProvider.notifier).setSearchQuery(v),
            decoration: InputDecoration(
              hintText: strings.isBn
                  ? 'অফলাইন স্মার্ট সার্চ (নাম বা ধরন)...'
                  : 'Instant offline search (name, extension)...',
              prefixIcon: const Icon(Icons.search_rounded),
            ),
          ),
          const SizedBox(height: 16),
          if (!_showTrash) ...[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  drive.currentFolderId == null
                      ? (strings.isBn ? 'টেলিগ্রাম ফোল্ডারসমূহ' : 'Cloud Folders')
                      : (strings.isBn ? 'সাব-ফোল্ডার' : 'Sub-folders'),
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                Row(
                  children: [
                    if (drive.currentFolderId != null)
                      TextButton.icon(
                        onPressed: () =>
                            ref.read(driveProvider.notifier).openFolder(null),
                        icon: const Icon(Icons.arrow_back_rounded),
                        label: Text(strings.isBn ? 'রুট' : 'Root'),
                      ),
                    OutlinedButton.icon(
                      onPressed: () => _showCreateFolderDialog(context),
                      icon: const Icon(Icons.create_new_folder_outlined),
                      label: Text(strings.isBn ? 'নতুন' : 'New Folder'),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: activeFolders
                  .map(
                    (folder) => SizedBox(
                      width: 170,
                      child: GlassCard(
                        onTap: () => ref
                            .read(driveProvider.notifier)
                            .openFolder(folder.id),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(
                              Icons.folder_rounded,
                              size: 32,
                              color: Color(folder.colorValue),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              folder.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context).textTheme.titleSmall,
                            ),
                            Text(
                              '[TVD] Private Group',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ),
                  )
                  .toList(),
            ),
            const SizedBox(height: 20),
          ],
          AsyncStateView<List<CloudFile>>(
            isLoading: drive.isLoading,
            errorMessage: drive.errorMessage,
            data: visibleFiles,
            isEmpty: (list) => list.isEmpty,
            emptyTitle: _showTrash
                ? (strings.isBn ? 'ট্র্যাশ খালি আছে' : 'Recycle Bin is empty')
                : strings.emptyDrive,
            emptyActionLabel: strings.isBn ? 'ফাইল আপলোড করুন' : 'Upload File',
            onEmptyAction: _showTrash
                ? null
                : () async {
                    final picked = await FilePicker.platform.pickFiles();
                    if (picked == null || picked.files.isEmpty) return;
                    final item = picked.files.first;
                    await ref.read(driveProvider.notifier).addLocalUpload(
                          fileName: item.name,
                          sizeBytes: item.size,
                          localPath: item.path ?? '',
                          isPremiumAccount:
                              auth.activeAccount?.isPremium ?? false,
                        );
                  },
            builder: (items) => ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (_, idx) {
                final file = items[idx];
                return GlassCard(
                  child: Row(
                    children: [
                      Icon(
                        file.isMedia
                            ? Icons.perm_media_outlined
                            : Icons.insert_drive_file_outlined,
                        color: AppTheme.cyanAccent,
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              file.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: Theme.of(context).textTheme.titleSmall,
                            ),
                            Text(
                              '${FileChunker.formatBytes(file.sizeBytes)} • ${file.isChunked ? '${file.chunkCount} chunks' : 'Single part'}',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                      if (_showTrash) ...[
                        IconButton(
                          tooltip: 'Restore',
                          onPressed: () => ref
                              .read(driveProvider.notifier)
                              .restoreFromTrash(file.id),
                          icon: const Icon(Icons.restore_from_trash_rounded),
                        ),
                        IconButton(
                          tooltip: 'Delete Forever',
                          onPressed: () => ref
                              .read(driveProvider.notifier)
                              .deletePermanently(file.id),
                          icon: const Icon(
                            Icons.delete_forever_outlined,
                            color: AppTheme.coralDanger,
                          ),
                        ),
                      ] else
                        IconButton(
                          tooltip: 'Move to 30-Day Trash',
                          onPressed: () => ref
                              .read(driveProvider.notifier)
                              .moveToTrash(file.id),
                          icon: const Icon(Icons.delete_outline_rounded),
                        ),
                    ],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showCreateFolderDialog(BuildContext context) async {
    final ctrl = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('New Telegram Cloud Folder'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: const InputDecoration(hintText: 'Folder name'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () {
              ref.read(driveProvider.notifier).createFolder(name: ctrl.text);
              Navigator.pop(ctx);
            },
            child: const Text('Create'),
          ),
        ],
      ),
    );
  }
}
