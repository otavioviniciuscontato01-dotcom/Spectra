import { useState } from "react";
import { BarChart3, Users, DollarSign } from "lucide-react";
import { cn } from "@/lib/utils";
import DashboardTab from "@/components/management/DashboardTab";
import ClientsTab from "@/components/management/ClientsTab";
import ExpensesTab from "@/components/management/ExpensesTab";

type Tab = "dashboard" | "clients" | "expenses";

const ManagementModule = () => {
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");

  const tabs = [
    { id: "dashboard" as const, icon: BarChart3, label: "Dashboard" },
    { id: "clients" as const, icon: Users, label: "Clientes" },
    { id: "expenses" as const, icon: DollarSign, label: "Gastos" },
  ];

  return (
    <div className="container max-w-7xl mx-auto px-6 py-8">
      {/* Header with Tabs */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-6 text-center bg-gradient-to-r from-primary via-primary-light to-primary bg-clip-text text-transparent">
          Gestão Comercial
        </h1>
        
        {/* Tabs Navigation */}
        <div className="flex justify-center gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-6 py-3 rounded-2xl transition-all duration-300",
                  isActive
                    ? "glass-strong text-primary shadow-md"
                    : "glass text-muted-foreground hover:text-foreground hover-scale"
                )}
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="animate-fade-in">
        {activeTab === "dashboard" && <DashboardTab />}
        {activeTab === "clients" && <ClientsTab />}
        {activeTab === "expenses" && <ExpensesTab />}
      </div>
    </div>
  );
};

export default ManagementModule;
