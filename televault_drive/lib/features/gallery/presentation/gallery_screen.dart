import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/file_chunker.dart';
import '../../../core/widgets/glass_components.dart';
import '../../drive/domain/entities/drive_entities.dart';

class GalleryScreen extends ConsumerStatefulWidget {
  const GalleryScreen({super.key});

  @override
  ConsumerState<GalleryScreen> createState() => _GalleryScreenState();
}

class _GalleryScreenState extends ConsumerState<GalleryScreen> {
  String _selectedCluster = 'All';

  @override
  Widget build(BuildContext context) {
    final drive = ref.watch(driveProvider);
    final strings = ref.watch(stringsProvider);

    final media = drive.files.where((f) {
      if (f.isDeleted || f.isEncryptedVault || !f.isMedia) return false;
      if (_selectedCluster == 'All') return true;
      return f.faceClusterTag == _selectedCluster;
    }).toList();

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(title: Text(strings.navGallery)),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: ['All', 'Portraits', 'Documents', 'Videos']
                    .map(
                      (tag) => Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(tag),
                          selected: _selectedCluster == tag,
                          onSelected: (_) =>
                              setState(() => _selectedCluster = tag),
                        ),
                      ),
                    )
                    .toList(),
              ),
            ),
            const SizedBox(height: 16),
            Expanded(
              child: AsyncStateView<List<CloudFile>>(
                isLoading: false,
                errorMessage: null,
                data: media,
                isEmpty: (list) => list.isEmpty,
                emptyTitle: strings.isBn
                    ? 'গ্যালারিতে এখনো কোনো ছবি বা ভিডিও ব্যাকআপ নেই'
                    : 'No backed-up photos or videos yet',
                emptyActionLabel:
                    strings.isBn ? 'ব্যাকআপ সেটিংস' : 'Configure Auto-Backup',
                builder: (items) => GridView.builder(
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    crossAxisSpacing: 12,
                    mainAxisSpacing: 12,
                    childAspectRatio: 1.1,
                  ),
                  itemCount: items.length,
                  itemBuilder: (_, idx) {
                    final item = items[idx];
                    return GlassCard(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            item.mimeType.startsWith('video/')
                                ? Icons.play_circle_outline_rounded
                                : Icons.photo_outlined,
                            size: 36,
                            color: AppTheme.cyanAccent,
                          ),
                          const SizedBox(height: 8),
                          Text(
                            item.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          Text(
                            FileChunker.formatBytes(item.sizeBytes),
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    );
                  },
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
