using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Oficina.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ServiceIntervals : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "recommended_interval_km",
                table: "service_offerings",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "recommended_interval_months",
                table: "service_offerings",
                type: "integer",
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_service_offerings_interval",
                table: "service_offerings",
                sql: "(recommended_interval_km IS NULL OR recommended_interval_km > 0) AND (recommended_interval_months IS NULL OR recommended_interval_months > 0)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_service_offerings_interval",
                table: "service_offerings");

            migrationBuilder.DropColumn(
                name: "recommended_interval_km",
                table: "service_offerings");

            migrationBuilder.DropColumn(
                name: "recommended_interval_months",
                table: "service_offerings");
        }
    }
}
