using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Oficina.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class CustomerQuotes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "customer_rejection_reason",
                table: "work_orders",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "customer_responded_at",
                table: "work_orders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "quote_expires_at",
                table: "work_orders",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "quote_token_hash",
                table: "work_orders",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "quote_total",
                table: "work_orders",
                type: "numeric(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_work_orders_quote_token_hash",
                table: "work_orders",
                column: "quote_token_hash",
                unique: true,
                filter: "quote_token_hash IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_work_orders_quote_token_hash",
                table: "work_orders");

            migrationBuilder.DropColumn(
                name: "customer_rejection_reason",
                table: "work_orders");

            migrationBuilder.DropColumn(
                name: "customer_responded_at",
                table: "work_orders");

            migrationBuilder.DropColumn(
                name: "quote_expires_at",
                table: "work_orders");

            migrationBuilder.DropColumn(
                name: "quote_token_hash",
                table: "work_orders");

            migrationBuilder.DropColumn(
                name: "quote_total",
                table: "work_orders");
        }
    }
}
