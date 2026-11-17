using Oficina.Application.Customers;
using Oficina.Application.Vehicles;
using Oficina.Domain.Customers;
using Oficina.Domain.Vehicles;

namespace Oficina.IntegrationTests.Infrastructure;

/// <summary>Builders of valid, unique test data (tests share one database, so values must not collide).</summary>
public static class TestData
{
    public static string Cpf()
    {
        var digits = Enumerable.Range(0, 9).Select(_ => Random.Shared.Next(10)).ToList();
        digits.Add(Check(digits, 10));
        digits.Add(Check(digits, 11));
        return string.Concat(digits);

        static int Check(List<int> d, int weight)
        {
            var sum = d.Select((v, i) => v * (weight - i)).Sum();
            var rest = sum % 11;
            return rest < 2 ? 0 : 11 - rest;
        }
    }

    public static string Cnpj()
    {
        var digits = Enumerable.Range(0, 8).Select(_ => Random.Shared.Next(10)).Concat([0, 0, 0, 1]).ToList();
        digits.Add(Check(digits, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]));
        digits.Add(Check(digits, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]));
        return string.Concat(digits);

        static int Check(List<int> d, int[] weights)
        {
            var sum = weights.Select((w, i) => w * d[i]).Sum();
            var rest = sum % 11;
            return rest < 2 ? 0 : 11 - rest;
        }
    }

    /// <summary>Random Mercosul plate (ABC1D23).</summary>
    public static string Plate()
    {
        char L() => (char)('A' + Random.Shared.Next(26));
        int D() => Random.Shared.Next(10);
        return $"{L()}{L()}{L()}{D()}{L()}{D()}{D()}";
    }

    public static CustomerInput Customer(string? name = null, string? cpf = null) => new(
        PersonType.Individual,
        name ?? $"Cliente {Guid.NewGuid():N}"[..20],
        null,
        cpf ?? Cpf(),
        "11987654321",
        "11987654321",
        "cliente@teste.local",
        new AddressDto("Rua das Oficinas", "100", null, "Centro", "São Paulo", "SP", "01001000"),
        null);

    public static VehicleInput Vehicle(Guid customerId, string? plate = null, int mileage = 50_000) => new(
        customerId, VehicleType.Car, "Volkswagen", "Gol", 2020, 2021, plate ?? Plate(), "Prata", mileage, null,
        FuelType.Flex, null);
}
