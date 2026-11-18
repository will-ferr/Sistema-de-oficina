using System.Reflection;

namespace Oficina.Application.Auth;

/// <summary>
/// Fine-grained permissions. Endpoints require permissions (never role names), and roles are
/// just named bundles of permissions stored as role claims. Adding a role never touches code.
/// </summary>
public static class Permissions
{
    public const string ClaimType = "permission";

    public static class Dashboard { public const string View = "dashboard.view"; }

    public static class Users { public const string Manage = "users.manage"; }

    public static class Customers
    {
        public const string View = "customers.view";
        public const string Manage = "customers.manage";
    }

    public static class Vehicles
    {
        public const string View = "vehicles.view";
        public const string Manage = "vehicles.manage";
    }

    public static class Employees
    {
        public const string View = "employees.view";
        public const string Manage = "employees.manage";
    }

    public static class Suppliers
    {
        public const string View = "suppliers.view";
        public const string Manage = "suppliers.manage";
    }

    public static class Catalog
    {
        public const string View = "catalog.view";
        public const string Manage = "catalog.manage";
    }

    public static class Stock
    {
        public const string View = "stock.view";
        public const string Manage = "stock.manage";
        public const string Adjust = "stock.adjust";
    }

    public static class WorkOrders
    {
        public const string View = "workorders.view";
        /// <summary>Open, edit items, change customer-facing data.</summary>
        public const string Manage = "workorders.manage";
        /// <summary>Mechanic actions: diagnosis, start, apply parts, wait for parts, complete.</summary>
        public const string Execute = "workorders.execute";
        public const string Approve = "workorders.approve";
        public const string Cancel = "workorders.cancel";
        /// <summary>Reopen a completed work order (managers only).</summary>
        public const string Reopen = "workorders.reopen";
    }

    public static class Finance
    {
        public const string View = "finance.view";
        public const string Manage = "finance.manage";
    }

    public static class Reports { public const string View = "reports.view"; }

    public static IReadOnlyList<string> All { get; } = typeof(Permissions)
        .GetNestedTypes()
        .SelectMany(t => t.GetFields(BindingFlags.Public | BindingFlags.Static))
        .Where(f => f.IsLiteral && f.FieldType == typeof(string))
        .Select(f => (string)f.GetRawConstantValue()!)
        .ToArray();
}

public static class Roles
{
    public const string Admin = "Admin";
    public const string Manager = "Manager";
    public const string Attendant = "Attendant";
    public const string Mechanic = "Mechanic";
    public const string Financial = "Financial";

    /// <summary>Initial permissions of each role (seeded; editable later without code changes).</summary>
    public static IReadOnlyDictionary<string, string[]> DefaultPermissions { get; } = new Dictionary<string, string[]>
    {
        [Admin] = Permissions.All.ToArray(),
        [Manager] = Permissions.All.Where(p => p != Permissions.Users.Manage).ToArray(),
        [Attendant] =
        [
            Permissions.Dashboard.View,
            Permissions.Customers.View, Permissions.Customers.Manage,
            Permissions.Vehicles.View, Permissions.Vehicles.Manage,
            Permissions.Employees.View, Permissions.Suppliers.View,
            Permissions.Catalog.View, Permissions.Stock.View,
            Permissions.WorkOrders.View, Permissions.WorkOrders.Manage, Permissions.WorkOrders.Approve
        ],
        [Mechanic] =
        [
            Permissions.Dashboard.View,
            Permissions.Customers.View, Permissions.Vehicles.View,
            Permissions.Catalog.View, Permissions.Stock.View,
            Permissions.WorkOrders.View, Permissions.WorkOrders.Execute
        ],
        [Financial] =
        [
            Permissions.Dashboard.View,
            Permissions.Customers.View, Permissions.Suppliers.View,
            Permissions.WorkOrders.View,
            Permissions.Finance.View, Permissions.Finance.Manage,
            Permissions.Reports.View
        ]
    };
}
