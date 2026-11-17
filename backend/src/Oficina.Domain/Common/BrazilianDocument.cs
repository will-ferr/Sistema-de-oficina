namespace Oficina.Domain.Common;

/// <summary>CPF/CNPJ helpers. Documents are stored with digits only.</summary>
public static class BrazilianDocument
{
    public static string Digits(string? value) => new((value ?? string.Empty).Where(char.IsAsciiDigit).ToArray());

    public static bool IsValidCpf(string? value)
    {
        var cpf = Digits(value);
        if (cpf.Length != 11 || cpf.Distinct().Count() == 1) return false;
        return CheckDigit(cpf, 9, [10, 9, 8, 7, 6, 5, 4, 3, 2]) == cpf[9] - '0'
               && CheckDigit(cpf, 10, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) == cpf[10] - '0';
    }

    public static bool IsValidCnpj(string? value)
    {
        var cnpj = Digits(value);
        if (cnpj.Length != 14 || cnpj.Distinct().Count() == 1) return false;
        return CheckDigit(cnpj, 12, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) == cnpj[12] - '0'
               && CheckDigit(cnpj, 13, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) == cnpj[13] - '0';
    }

    public static bool IsValid(string? value) => IsValidCpf(value) || IsValidCnpj(value);

    /// <summary>Masks a document for listings (LGPD): 529.***.***-25 / 11.***.***/0001-81.</summary>
    public static string Mask(string? value)
    {
        var d = Digits(value);
        return d.Length switch
        {
            11 => $"{d[..3]}.***.***-{d[9..]}",
            14 => $"{d[..2]}.***.***/{d[8..12]}-{d[12..]}",
            _ => string.Empty
        };
    }

    private static int CheckDigit(string digits, int length, int[] weights)
    {
        var sum = 0;
        for (var i = 0; i < length; i++) sum += (digits[i] - '0') * weights[i];
        var rest = sum % 11;
        return rest < 2 ? 0 : 11 - rest;
    }
}

/// <summary>Brazilian license plates: old (ABC1234) and Mercosul (ABC1D23). Stored uppercase without separators.</summary>
public static class LicensePlate
{
    public static string Normalize(string? value) =>
        new string((value ?? string.Empty).Where(char.IsAsciiLetterOrDigit).ToArray()).ToUpperInvariant();

    public static bool IsValid(string? value)
    {
        var p = Normalize(value);
        return p.Length == 7
               && p[..3].All(char.IsAsciiLetter)
               && char.IsAsciiDigit(p[3])
               && char.IsAsciiLetterOrDigit(p[4])
               && p[5..].All(char.IsAsciiDigit);
    }
}
