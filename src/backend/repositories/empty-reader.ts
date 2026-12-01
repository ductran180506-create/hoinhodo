// The caller holds CarrotStoryState while deciding whether to replace this profile.
export const emptyReaderProfile = `
    EXISTS (SELECT 1 FROM dbo.Users WHERE Id = @existing AND Id LIKE 'reader-%'
        AND Role = 'user' AND VipUntil IS NULL AND IsVip = 0
        AND (Pin IS NULL OR Pin IN ('', '0000', '1234')))
    AND NOT EXISTS (SELECT 1 FROM dbo.ReaderIdentityAliases WHERE PreviousUserId = @existing OR UserId = @existing)
    AND NOT EXISTS (SELECT 1 FROM dbo.PaidGuestGmail WHERE UserId = @existing AND State = 'approved')
    AND NOT EXISTS (SELECT 1 FROM dbo.Wallets WHERE UserId = @existing AND Balance <> 0)
    AND NOT EXISTS (SELECT 1 FROM dbo.Orders WHERE UserId = @existing)
    AND NOT EXISTS (SELECT 1 FROM dbo.UnlockedChapters WHERE UserId = @existing)
    AND NOT EXISTS (SELECT 1 FROM dbo.ReaderCheckins WHERE UserId = @existing)
    AND NOT EXISTS (SELECT 1 FROM dbo.LuckyWheelSpins WHERE UserId = @existing)
    AND NOT EXISTS (SELECT 1 FROM dbo.ChapterTips WHERE UserId = @existing)
    AND NOT EXISTS (SELECT 1 FROM dbo.SupportConversations WHERE UserId = @existing)
    AND NOT EXISTS (SELECT 1 FROM dbo.Comments WHERE UserId = @existing)
    AND NOT EXISTS (SELECT 1 FROM dbo.Feedbacks WHERE UserId = @existing)
`;
