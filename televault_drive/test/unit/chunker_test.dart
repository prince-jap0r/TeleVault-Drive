import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:televault_drive/core/utils/file_chunker.dart';

void main() {
  group('FileChunker', () {
    test('plans single part when under standard 1.95 GiB threshold', () {
      final chunks = FileChunker.planChunks(
        fileName: 'backup.zip',
        totalBytes: 1024 * 1024 * 500,
        maxChunkBytes: FileChunker.maxChunkSizeForAccount(isPremium: false),
      );
      expect(chunks.length, 1);
      expect(chunks.first.partFileName, 'backup.zip');
    });

    test('splits >2GB file into sequential .part001, .part002 descriptors', () {
      const twoPointFiveGb = 2684354560;
      final chunks = FileChunker.planChunks(
        fileName: 'movie.mkv',
        totalBytes: twoPointFiveGb,
        maxChunkBytes: FileChunker.maxChunkSizeForAccount(isPremium: false),
      );
      expect(chunks.length, 2);
      expect(chunks[0].partFileName, 'movie.mkv.part001');
      expect(chunks[1].partFileName, 'movie.mkv.part002');
      expect(chunks[0].lengthBytes + chunks[1].lengthBytes, twoPointFiveGb);
    });

    test('streams split and merge without corrupting bytes', () async {
      final tempDir = await Directory.systemTemp.createTemp('tvd_chunk_test_');
      try {
        final src = File('${tempDir.path}/sample.bin');
        final payload = List<int>.generate(25000, (i) => i % 256);
        await src.writeAsBytes(payload);

        final parts = await FileChunker.splitFileStreaming(
          sourceFile: src,
          outputDir: Directory('${tempDir.path}/parts'),
          maxChunkBytes: 10000,
        );
        expect(parts.length, 3);

        final merged = File('${tempDir.path}/merged.bin');
        await FileChunker.mergeChunksStreaming(
          chunkFiles: parts,
          targetFile: merged,
        );
        expect(await merged.readAsBytes(), payload);
        expect(
          await FileChunker.computeFileSha256(src),
          await FileChunker.computeFileSha256(merged),
        );
      } finally {
        await tempDir.delete(recursive: true);
      }
    });
  });
}
