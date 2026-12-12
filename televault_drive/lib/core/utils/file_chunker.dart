import 'dart:async';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:path/path.dart' as p;
import '../constants/app_constants.dart';

class ChunkDescriptor {
  final int index;
  final int startByte;
  final int endByte;
  final int lengthBytes;
  final String partFileName;

  const ChunkDescriptor({
    required this.index,
    required this.startByte,
    required this.endByte,
    required this.lengthBytes,
    required this.partFileName,
  });
}

/// Stream-based file chunker & merger keeping RAM consumption under 80 MB for >2GB / >4GB files.
abstract final class FileChunker {
  static int maxChunkSizeForAccount({required bool isPremium}) {
    return isPremium
        ? AppConstants.premiumMaxChunkBytes
        : AppConstants.standardMaxChunkBytes;
  }

  static List<ChunkDescriptor> planChunks({
    required String fileName,
    required int totalBytes,
    required int maxChunkBytes,
  }) {
    if (totalBytes <= 0) return const [];
    if (totalBytes <= maxChunkBytes) {
      return [
        ChunkDescriptor(
          index: 0,
          startByte: 0,
          endByte: totalBytes,
          lengthBytes: totalBytes,
          partFileName: fileName,
        ),
      ];
    }

    final chunks = <ChunkDescriptor>[];
    var offset = 0;
    var index = 0;
    while (offset < totalBytes) {
      final end = (offset + maxChunkBytes < totalBytes)
          ? offset + maxChunkBytes
          : totalBytes;
      final partNum = (index + 1).toString().padLeft(3, '0');
      chunks.add(
        ChunkDescriptor(
          index: index,
          startByte: offset,
          endByte: end,
          lengthBytes: end - offset,
          partFileName: '$fileName.part$partNum',
        ),
      );
      offset = end;
      index++;
    }
    return chunks;
  }

  /// Splits [sourceFile] sequentially into [outputDir] using 1 MB IO streams.
  static Future<List<File>> splitFileStreaming({
    required File sourceFile,
    required Directory outputDir,
    required int maxChunkBytes,
    void Function(int chunkIndex, int bytesWritten, int totalBytes)? onProgress,
  }) async {
    final totalBytes = await sourceFile.length();
    final descriptors = planChunks(
      fileName: p.basename(sourceFile.path),
      totalBytes: totalBytes,
      maxChunkBytes: maxChunkBytes,
    );

    if (descriptors.length <= 1) {
      return [sourceFile];
    }

    if (!await outputDir.exists()) {
      await outputDir.create(recursive: true);
    }

    final createdFiles = <File>[];
    var totalWritten = 0;

    for (final chunk in descriptors) {
      final outFile = File(p.join(outputDir.path, chunk.partFileName));
      final sink = outFile.openWrite();
      final stream = sourceFile.openRead(chunk.startByte, chunk.endByte);
      await for (final buffer in stream) {
        sink.add(buffer);
        totalWritten += buffer.length;
        onProgress?.call(chunk.index, totalWritten, totalBytes);
      }
      await sink.flush();
      await sink.close();
      createdFiles.add(outFile);
    }

    return createdFiles;
  }

  /// Reassembles [chunkFiles] sequentially into [targetFile] without loading whole files into RAM.
  static Future<File> mergeChunksStreaming({
    required List<File> chunkFiles,
    required File targetFile,
    void Function(int bytesMerged)? onProgress,
  }) async {
    final sink = targetFile.openWrite();
    var mergedBytes = 0;
    try {
      for (final chunk in chunkFiles) {
        await for (final buffer in chunk.openRead()) {
          sink.add(buffer);
          mergedBytes += buffer.length;
          onProgress?.call(mergedBytes);
        }
      }
      await sink.flush();
    } finally {
      await sink.close();
    }
    return targetFile;
  }

  /// Computes SHA-256 hash via streaming digest for duplicate detection.
  static Future<String> computeFileSha256(File file) async {
    final digest = await sha256.bind(file.openRead()).first;
    return digest.toString();
  }

  static String formatBytes(int bytes) {
    if (bytes < 1024) return '$bytes B';
    const units = ['KB', 'MB', 'GB', 'TB'];
    var value = bytes / 1024.0;
    var unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex++;
    }
    return '${value.toStringAsFixed(value >= 100 ? 0 : 1)} ${units[unitIndex]}';
  }
}
