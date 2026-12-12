enum TransferDirection { upload, download }

enum TransferStatus {
  queued,
  running,
  paused,
  waitingFlood,
  completed,
  failed,
}

class TransferTask {
  final String taskId;
  final String fileId;
  final String fileName;
  final TransferDirection direction;
  final String localPath;
  final int totalBytes;
  final int transferredBytes;
  final int currentChunkIndex;
  final int totalChunks;
  final TransferStatus status;
  final int retryCount;
  final int? floodWaitRemainingSeconds;
  final String? errorMessage;

  const TransferTask({
    required this.taskId,
    required this.fileId,
    required this.fileName,
    required this.direction,
    required this.localPath,
    required this.totalBytes,
    this.transferredBytes = 0,
    this.currentChunkIndex = 0,
    this.totalChunks = 1,
    this.status = TransferStatus.queued,
    this.retryCount = 0,
    this.floodWaitRemainingSeconds,
    this.errorMessage,
  });

  double get progress {
    if (totalBytes <= 0) return 0;
    final ratio = transferredBytes / totalBytes;
    return ratio.clamp(0.0, 1.0);
  }

  TransferTask copyWith({
    int? transferredBytes,
    int? currentChunkIndex,
    TransferStatus? status,
    int? retryCount,
    int? floodWaitRemainingSeconds,
    String? errorMessage,
  }) {
    return TransferTask(
      taskId: taskId,
      fileId: fileId,
      fileName: fileName,
      direction: direction,
      localPath: localPath,
      totalBytes: totalBytes,
      transferredBytes: transferredBytes ?? this.transferredBytes,
      currentChunkIndex: currentChunkIndex ?? this.currentChunkIndex,
      totalChunks: totalChunks,
      status: status ?? this.status,
      retryCount: retryCount ?? this.retryCount,
      floodWaitRemainingSeconds: floodWaitRemainingSeconds,
      errorMessage: errorMessage,
    );
  }
}
