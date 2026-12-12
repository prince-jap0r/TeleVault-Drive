enum TelegramAuthStage {
  initializing,
  unauthenticated,
  awaitingPhone,
  awaitingQrScan,
  awaitingOtp,
  awaitingTwoFactorPassword,
  authenticated,
}

class TelegramAccount {
  final String accountId;
  final String displayName;
  final String phoneMasked;
  final bool isPremium;
  final int? rootIndexChatId;
  final int? trashChatId;
  final DateTime lastActiveAt;

  const TelegramAccount({
    required this.accountId,
    required this.displayName,
    required this.phoneMasked,
    required this.isPremium,
    this.rootIndexChatId,
    this.trashChatId,
    required this.lastActiveAt,
  });

  TelegramAccount copyWith({
    String? displayName,
    bool? isPremium,
    int? rootIndexChatId,
    int? trashChatId,
    DateTime? lastActiveAt,
  }) {
    return TelegramAccount(
      accountId: accountId,
      displayName: displayName ?? this.displayName,
      phoneMasked: phoneMasked,
      isPremium: isPremium ?? this.isPremium,
      rootIndexChatId: rootIndexChatId ?? this.rootIndexChatId,
      trashChatId: trashChatId ?? this.trashChatId,
      lastActiveAt: lastActiveAt ?? this.lastActiveAt,
    );
  }
}
