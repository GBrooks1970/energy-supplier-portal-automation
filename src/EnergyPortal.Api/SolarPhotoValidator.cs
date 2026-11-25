using System.Security.Cryptography;

namespace EnergyPortal.Api;

public sealed record ValidatedPhoto(string FileName, string ContentType, long SizeBytes, string Sha256Hex);

public static class SolarPhotoValidator
{
    public const long MaxPhotoSizeBytes = 2 * 1024 * 1024; // 2 MiB

    private static readonly HashSet<string> AllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/png",
        "image/jpeg",
        "image/webp"
    };

    public static async Task<(ValidatedPhoto? Photo, DomainError? Error)> ValidateAsync(
        IFormFile? file,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
        {
            return (null, new DomainError(
                422,
                "Meter photo required",
                "A non-empty meter photo (PNG, JPEG, or WebP) must be uploaded.",
                "EMPTY_PHOTO"));
        }

        if (file.Length > MaxPhotoSizeBytes)
        {
            return (null, new DomainError(
                422,
                "Meter photo too large",
                $"Meter photo exceeds maximum allowed size of {MaxPhotoSizeBytes} bytes (2 MiB).",
                "PHOTO_TOO_LARGE"));
        }

        var contentType = (file.ContentType ?? string.Empty).Trim().ToLowerInvariant();
        if (!AllowedMimeTypes.Contains(contentType))
        {
            return (null, new DomainError(
                422,
                "Unsupported photo file type",
                $"Content type '{contentType}' is not supported. Upload PNG, JPEG, or WebP.",
                "UNSUPPORTED_PHOTO_TYPE"));
        }

        await using var ms = new MemoryStream();
        await file.CopyToAsync(ms, cancellationToken);
        var bytes = ms.ToArray();

        if (!MatchesMagicBytes(contentType, bytes))
        {
            return (null, new DomainError(
                422,
                "Invalid photo file signature",
                $"Uploaded file bytes do not match declared content type '{contentType}'.",
                "INVALID_PHOTO_SIGNATURE"));
        }

        var sha256 = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        var safeName = Path.GetFileName(string.IsNullOrWhiteSpace(file.FileName) ? "meter-photo" : file.FileName);

        return (new ValidatedPhoto(safeName, contentType, bytes.LongLength, sha256), null);
    }

    private static bool MatchesMagicBytes(string contentType, byte[] bytes) =>
        contentType switch
        {
            "image/png" => bytes.Length >= 8 &&
                           bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47 &&
                           bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A,
            "image/jpeg" => bytes.Length >= 3 &&
                            bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF,
            "image/webp" => bytes.Length >= 12 &&
                            bytes[0] == (byte)'R' && bytes[1] == (byte)'I' && bytes[2] == (byte)'F' && bytes[3] == (byte)'F' &&
                            bytes[8] == (byte)'W' && bytes[9] == (byte)'E' && bytes[10] == (byte)'B' && bytes[11] == (byte)'P',
            _ => false
        };
}
