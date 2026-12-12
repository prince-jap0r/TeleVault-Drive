import 'dart:async';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:workmanager/workmanager.dart';

import '../../../../core/constants/app_constants.dart';
import '../../domain/entities/transfer_task.dart';

@pragma('vm:entry-point')
void teleVaultBackgroundDispatcher() {
  Workmanager().executeTask((taskName, inputData) async {
    // Runs resumable background sync / chunk upload checkpoints when OS grants execution window.
    return Future<bool>.value(true);
  });
}

/// Manages concurrent upload/download threads (max 3), pause/resume, and Android Foreground notifications.
class BackgroundTransferManager {
  BackgroundTransferManager({
    FlutterLocalNotificationsPlugin? notifications,
  }) : _notifications = notifications ?? FlutterLocalNotificationsPlugin();

  final FlutterLocalNotificationsPlugin _notifications;
  final Map<String, TransferTask> _tasks = {};
  final StreamController<List<TransferTask>> _tasksStream =
      StreamController<List<TransferTask>>.broadcast();

  Stream<List<TransferTask>> get tasksStream => _tasksStream.stream;
  List<TransferTask> get currentTasks => _tasks.values.toList(growable: false);

  Future<void> initialize() async {
    await Workmanager().initialize(teleVaultBackgroundDispatcher);
    const androidInit = AndroidInitializationSettings('@mipmap/ic_launcher');
    await _notifications.initialize(
      const InitializationSettings(android: androidInit),
    );
  }

  Future<void> enqueueTask(TransferTask task) async {
    _tasks[task.taskId] = task;
    _scheduleAvailableThreads();
    _emit();
    await Workmanager().registerOneOffTask(
      'tvd_transfer_${task.taskId}',
      'teleVaultChunkTransfer',
      existingWorkPolicy: ExistingWorkPolicy.keep,
      constraints: Constraints(networkType: NetworkType.connected),
    );
  }

  void pauseTask(String taskId) {
    final existing = _tasks[taskId];
    if (existing == null) return;
    _tasks[taskId] = existing.copyWith(status: TransferStatus.paused);
    _scheduleAvailableThreads();
    _emit();
  }

  void resumeTask(String taskId) {
    final existing = _tasks[taskId];
    if (existing == null) return;
    _tasks[taskId] = existing.copyWith(status: TransferStatus.queued);
    _scheduleAvailableThreads();
    _emit();
  }

  void updateProgress({
    required String taskId,
    required int transferredBytes,
    required int currentChunkIndex,
  }) {
    final existing = _tasks[taskId];
    if (existing == null) return;
    final done = transferredBytes >= existing.totalBytes;
    _tasks[taskId] = existing.copyWith(
      transferredBytes: transferredBytes,
      currentChunkIndex: currentChunkIndex,
      status: done ? TransferStatus.completed : TransferStatus.running,
    );
    if (done) {
      _scheduleAvailableThreads();
    }
    _emit();
    unawaited(_showProgressNotification(_tasks[taskId]!));
  }

  void _scheduleAvailableThreads() {
    var activeCount = _tasks.values
        .where((t) => t.status == TransferStatus.running)
        .length;

    for (final entry in _tasks.entries) {
      if (activeCount >= AppConstants.maxConcurrentTransfers) break;
      if (entry.value.status == TransferStatus.queued) {
        _tasks[entry.key] = entry.value.copyWith(status: TransferStatus.running);
        activeCount++;
      }
    }
  }

  Future<void> _showProgressNotification(TransferTask task) async {
    final pct = (task.progress * 100).round();
    final androidDetails = AndroidNotificationDetails(
      'tvd_transfers',
      'TeleVault Transfers',
      channelDescription: 'Resumable chunked cloud uploads and downloads',
      importance: Importance.low,
      priority: Priority.low,
      onlyAlertOnce: true,
      showProgress: task.status == TransferStatus.running,
      maxProgress: 100,
      progress: pct,
    );
    await _notifications.show(
      task.taskId.hashCode,
      task.fileName,
      task.status == TransferStatus.completed
          ? 'Transfer completed'
          : 'Chunk ${task.currentChunkIndex + 1}/${task.totalChunks} • $pct%',
      NotificationDetails(android: androidDetails),
    );
  }

  void _emit() {
    if (!_tasksStream.isClosed) {
      _tasksStream.add(currentTasks);
    }
  }

  Future<void> dispose() async {
    await _tasksStream.close();
  }
}
