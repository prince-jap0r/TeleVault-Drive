import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shimmer/shimmer.dart';

/// Frosted Glassmorphism container adhering to Deep Navy & Cyan highlights.
class GlassCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final BorderRadius? borderRadius;

  const GlassCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.onTap,
    this.borderRadius,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final radius = borderRadius ?? BorderRadius.circular(20);

    final box = ClipRRect(
      borderRadius: radius,
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            borderRadius: radius,
            color: isDark
                ? const Color(0xB80D1B36)
                : Colors.white.withValues(alpha: 0.88),
            border: Border.all(
              color: isDark
                  ? const Color(0x2800D2FF)
                  : const Color(0xFFD9E2EF),
            ),
          ),
          // Transparent Material so descendant ListTiles / buttons paint
          // their ink splashes above the decorated box (Flutter 3.50
          // asserts on ListTiles buried under a colored DecoratedBox).
          child: Material(
            type: MaterialType.transparency,
            child: child,
          ),
        ),
      ),
    );

    if (onTap == null) return box;

    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: radius,
        onTap: () {
          HapticFeedback.selectionClick();
          onTap!();
        },
        child: box,
      ),
    );
  }
}

/// Shimmer loading skeleton satisfying the mandatory 4-state UI rule.
class ShimmerListSkeleton extends StatelessWidget {
  final int itemCount;
  const ShimmerListSkeleton({super.key, this.itemCount = 5});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Shimmer.fromColors(
      baseColor: isDark ? const Color(0xFF0D1B36) : const Color(0xFFE2E8F0),
      highlightColor: isDark ? const Color(0xFF19325E) : const Color(0xFFF8FAFC),
      child: ListView.separated(
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        itemCount: itemCount,
        separatorBuilder: (_, __) => const SizedBox(height: 12),
        itemBuilder: (_, __) => Container(
          height: 72,
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
          ),
        ),
      ),
    );
  }
}

/// Reusable 4-state view handler: Loading (Shimmer), Error (+Retry), Empty (+CTA), Data.
class AsyncStateView<T> extends StatelessWidget {
  final bool isLoading;
  final String? errorMessage;
  final VoidCallback? onRetry;
  final T? data;
  final bool Function(T value) isEmpty;
  final String emptyTitle;
  final String emptyActionLabel;
  final VoidCallback? onEmptyAction;
  final Widget Function(T value) builder;

  const AsyncStateView({
    super.key,
    required this.isLoading,
    required this.errorMessage,
    required this.data,
    required this.isEmpty,
    required this.emptyTitle,
    required this.emptyActionLabel,
    required this.builder,
    this.onRetry,
    this.onEmptyAction,
  });

  @override
  Widget build(BuildContext context) {
    if (isLoading) {
      return const ShimmerListSkeleton();
    }
    if (errorMessage != null) {
      return GlassCard(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.error_outline_rounded,
                size: 40, color: Theme.of(context).colorScheme.error),
            const SizedBox(height: 12),
            Text(
              errorMessage!,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            if (onRetry != null) ...[
              const SizedBox(height: 16),
              OutlinedButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh_rounded),
                label: const Text('Retry'),
              ),
            ],
          ],
        ),
      );
    }

    final current = data;
    if (current == null || isEmpty(current)) {
      return GlassCard(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.cloud_queue_rounded,
                size: 48, color: Theme.of(context).colorScheme.primary),
            const SizedBox(height: 12),
            Text(
              emptyTitle,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium,
            ),
            if (onEmptyAction != null) ...[
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: onEmptyAction,
                icon: const Icon(Icons.add_rounded),
                label: Text(emptyActionLabel),
              ),
            ],
          ],
        ),
      );
    }

    return builder(current);
  }
}
