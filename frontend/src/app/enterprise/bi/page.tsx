'use client';

export default function CommerceDataBI() {
  return (
    <div className="container mx-auto p-4">
      <h1 className="text-3xl font-bold mb-6">Commerce Data & Business Intelligence</h1>
      <p className="text-lg text-gray-600 mb-6">
        Access comprehensive dashboards and reports for platform administrators, vendors,
        and enterprise customers. Gain insights into sales, revenue, customer behavior,
        and market trends.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <DashboardCard title="Platform Overview" link="/enterprise/bi/platform" />
        <DashboardCard title="Vendor Performance" link="/enterprise/bi/vendors" />
        <DashboardCard title="Customer Insights" link="/enterprise/bi/customers" />
        <DashboardCard title="Sales & Revenue" link="/enterprise/bi/sales" />
        <DashboardCard title="Product Performance" link="/enterprise/bi/products" />
        <DashboardCard title="Inventory Trends" link="/enterprise/bi/inventory" />
        <DashboardCard title="Fraud & Risk Analytics" link="/enterprise/bi/fraud" />
        <DashboardCard title="System Health" link="/enterprise/bi/system-health" />
        {/* Add more cards as needed for specific BI sections */}
      </div>
    </div>
  );
}

function DashboardCard({ title, link }: { title: string; link: string }) {
  return (
    <Link href={link} className="block bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
      <h3 className="text-xl font-semibold mb-3">{title}</h3>
      <p className="text-gray-600">View detailed analytics and reports.</p>
    </Link>
  );
}
