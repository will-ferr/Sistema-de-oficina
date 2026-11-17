using Oficina.Domain.Catalog;
using Oficina.Domain.Common;
using Oficina.Domain.Customers;
using Oficina.Domain.Vehicles;
using Shouldly;

namespace Oficina.UnitTests.Domain;

public class BrazilianDocumentTests
{
    [Theory]
    [InlineData("529.982.247-25")]
    [InlineData("52998224725")]
    public void Accepts_valid_cpf(string cpf) => BrazilianDocument.IsValidCpf(cpf).ShouldBeTrue();

    [Theory]
    [InlineData("529.982.247-24")]
    [InlineData("111.111.111-11")]
    [InlineData("1234")]
    [InlineData("")]
    public void Rejects_invalid_cpf(string cpf) => BrazilianDocument.IsValidCpf(cpf).ShouldBeFalse();

    [Fact]
    public void Validates_cnpj_check_digits()
    {
        BrazilianDocument.IsValidCnpj("11.222.333/0001-81").ShouldBeTrue();
        BrazilianDocument.IsValidCnpj("11.222.333/0001-80").ShouldBeFalse();
    }

    [Fact]
    public void Masks_documents_for_listings()
    {
        BrazilianDocument.Mask("52998224725").ShouldBe("529.***.***-25");
        BrazilianDocument.Mask("11222333000181").ShouldBe("11.***.***/0001-81");
    }
}

public class LicensePlateTests
{
    [Theory]
    [InlineData("ABC1234", "ABC1234")]
    [InlineData("abc-1234", "ABC1234")]
    [InlineData("bra 2e19", "BRA2E19")]
    public void Normalizes_old_and_mercosul_plates(string input, string expected)
    {
        LicensePlate.IsValid(input).ShouldBeTrue();
        LicensePlate.Normalize(input).ShouldBe(expected);
    }

    [Theory]
    [InlineData("AB12345")]
    [InlineData("ABCD123")]
    [InlineData("ABC12345")]
    public void Rejects_invalid_plates(string plate) => LicensePlate.IsValid(plate).ShouldBeFalse();
}

public class CustomerTests
{
    [Fact]
    public void Individual_requires_a_valid_cpf()
    {
        Should.Throw<DomainException>(() => new Customer(PersonType.Individual, "João", "11222333000181", "11999999999"))
            .Message.ShouldBe("CPF inválido.");
    }

    [Fact]
    public void Company_requires_a_valid_cnpj()
    {
        var customer = new Customer(PersonType.Company, "Transportes LTDA", "11.222.333/0001-81", "(11) 3333-4444");

        customer.Document.ShouldBe("11222333000181");
        customer.Phone.ShouldBe("1133334444");
    }
}

public class VehicleTests
{
    private static Vehicle NewVehicle(int mileage = 10_000) =>
        new(Guid.NewGuid(), VehicleType.Motorcycle, "Honda", "CG 160", 2022, 2022, "abc1d23", mileage, FuelType.Flex);

    [Fact]
    public void Stores_the_plate_normalized() => NewVehicle().Plate.ShouldBe("ABC1D23");

    [Fact]
    public void Odometer_cannot_go_back()
    {
        var vehicle = NewVehicle(10_000);

        Should.Throw<DomainException>(() => vehicle.SetMileage(9_000)).Code.ShouldBe("mileage_decrease");
        vehicle.SetMileage(12_000);
        vehicle.CurrentMileage.ShouldBe(12_000);
    }

    [Fact]
    public void Readings_from_work_orders_only_move_the_odometer_forward()
    {
        var vehicle = NewVehicle(10_000);

        vehicle.RegisterMileage(8_000);
        vehicle.CurrentMileage.ShouldBe(10_000);
        vehicle.RegisterMileage(11_000);
        vehicle.CurrentMileage.ShouldBe(11_000);
    }

    [Fact]
    public void Model_year_must_be_the_manufacture_year_or_the_next()
    {
        Should.Throw<DomainException>(() =>
            new Vehicle(Guid.NewGuid(), VehicleType.Car, "Fiat", "Uno", 2020, 2022, "ABC1234", 0, FuelType.Flex));
    }
}

public class ServiceOfferingTests
{
    [Theory]
    [InlineData(ServiceApplicability.Both, VehicleType.Car, true)]
    [InlineData(ServiceApplicability.Car, VehicleType.Motorcycle, false)]
    [InlineData(ServiceApplicability.Motorcycle, VehicleType.Motorcycle, true)]
    public void Applicability_matches_vehicle_type(ServiceApplicability applicability, VehicleType type, bool expected) =>
        new ServiceOffering("Serviço", Guid.NewGuid(), 10m, 30, applicability).AppliesTo(type).ShouldBe(expected);
}
