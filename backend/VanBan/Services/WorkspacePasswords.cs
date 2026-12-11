using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Org.BouncyCastle.Crypto.Generators;

namespace VanBan.Services;

internal static class WorkspacePasswords
{
    public static string Token() => Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));

    public static string HashToken(string value) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    public static string Create(string password)
    {
        var salt = Token();
        return $"scrypt$131072$8$1${salt}${Convert.ToHexStringLower(Derive(password, salt))}";
    }

    public static bool Matches(string password, string encoded)
    {
        if (Regex.IsMatch(encoded, @"\A\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}\z"))
            return OpenBsdBCrypt.CheckPassword(encoded, password.ToCharArray());

        var parts = encoded.Split('$');
        if (parts.Length != 6 || parts[0] != "scrypt" || parts[1] != "131072" || parts[2] != "8" || parts[3] != "1"
            || !Regex.IsMatch(parts[4], @"\A[0-9a-f]{64}\z") || !Regex.IsMatch(parts[5], @"\A[0-9a-f]{128}\z"))
            return false;

        return CryptographicOperations.FixedTimeEquals(Derive(password, parts[4]), Convert.FromHexString(parts[5]));
    }

    private static byte[] Derive(string password, string salt) =>
        SCrypt.Generate(Encoding.UTF8.GetBytes(password), Encoding.UTF8.GetBytes(salt), 131072, 8, 1, 64);
}
