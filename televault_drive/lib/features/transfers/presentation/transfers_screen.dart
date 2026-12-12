import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/app_providers.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/file_chunker.dart';
import '../../../core/widgets/glass_components.dart';
import '../domain/entities/transfer_task.dart';

class TransfersScreen extends ConsumerWidget {
  const TransfersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final manager = ref.watch(transferManagerProvider);
    final strings = ref.watch(stringsProvider);

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(title: Text(strings.navTransfers)),
      body: StreamBuilder<List<TransferTask>>(
        stream: manager.tasksStream,
        initialData: manager.currentTasks,
        builder: (context, snapshot) {
          final tasks = snapshot.data ?? const [];
          return Padding(
            padding: const EdgeInsets.all(16),
            child: AsyncStateView<List<TransferTask>>(
              isLoading: false,
              errorMessage: null,
              data: tasks,
              isEmpty: (list) => list.isEmpty,
              emptyTitle: strings.isBn
                  ? 'কোনো সক্রিয় বা সাম্প্রতিক ট্রান্সফার নেই'
                  : 'No active or queued chunk transfers',
              emptyActionLabel:
                  strings.isBn ? 'ড্রাইভে যান' : 'Go to Drive',
              builder: (list) => ListView.separated(
                itemCount: list.length,
                separatorBuilder: (_, __) => const SizedBox(height: 12),
                itemBuilder: (_, idx) {
                  final task = list[idx];
                  return GlassCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Icon(
                              task.direction == TransferDirection.upload
                                  ? Icons.cloud_upload_outlined
                                  : Icons.cloud_download_outlined,
                              color: AppTheme.cyanAccent,
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                task.fileName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            if (task.status == TransferStatus.running)
                              IconButton(
                                onPressed: () => manager.pauseTask(task.taskId),
                                icon: const Icon(Icons.pause_rounded),
                              )
                            else if (task.status == TransferStatus.paused)
                              IconButton(
                                onPressed: () => manager.resumeTask(task.taskId),
                                icon: const Icon(Icons.play_arrow_rounded),
                              ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        LinearProgressIndicator(
                          value: task.progress,
                          color: AppTheme.cyanAccent,
                          backgroundColor: Colors.white12,
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${FileChunker.formatBytes(task.transferredBytes)} / ${FileChunker.formatBytes(task.totalBytes)} • Chunk ${task.currentChunkIndex + 1}/${task.totalChunks} • ${task.status.name}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
          );
        },
      ),
    );
  }
}
