using Oficina.Domain.Common;
using Shouldly;

namespace Oficina.UnitTests.Domain;

public class BaseEntityTests
{
    private sealed class SampleEntity : BaseEntity;

    [Fact]
    public void New_entities_get_a_time_ordered_uuid_v7()
    {
        var first = new SampleEntity();
        var second = new SampleEntity();

        first.Id.Version.ShouldBe(7);
        first.Id.ShouldNotBe(second.Id);
    }
}
