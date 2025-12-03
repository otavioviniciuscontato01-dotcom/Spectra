import { useState } from "react";
import { useNavigate } from "react-router-dom";
import DockNavigation from "@/components/DockNavigation";
import ProspectingModule from "@/components/modules/ProspectingModule";
import WhatsAppModule from "@/components/modules/WhatsAppModule";
import ManagementModule from "@/components/modules/ManagementModule";
import spectraLogo from "@/assets/spectra-logo.png";

type Module = "prospecting" | "whatsapp" | "management";

const Index = () => {
  const navigate = useNavigate();
  const [activeModule, setActiveModule] = useState<Module>("prospecting");

  const renderModule = () => {
    switch (activeModule) {
      case "prospecting":
        return <ProspectingModule />;
      case "whatsapp":
        return <WhatsAppModule />;
      case "management":
        return <ManagementModule />;
    }
  };

  return (
    <div className="min-h-screen w-full bg-background relative overflow-hidden">
      {/* Gradient Glow Background */}
      <div className="gradient-glow fixed inset-0 pointer-events-none" />
      
      {/* Header with Logo */}
      <header className="fixed top-0 left-0 right-0 z-50 p-6 flex justify-center">
        <button
          onClick={() => navigate("/")}
          className="group hover-scale transition-all"
        >
          <img
            src={spectraLogo}
            alt="Spectra"
            className="w-16 h-16 object-contain drop-shadow-lg group-hover:drop-shadow-2xl transition-all"
            style={{
              filter: "drop-shadow(0 0 20px rgba(139, 92, 246, 0.4))",
            }}
          />
        </button>
      </header>

      
      {/* Main Content */}
      <main className="relative z-10 pb-32 pt-20 min-h-screen">
        <div className="animate-fade-in">
          {renderModule()}
        </div>
      </main>

      {/* macOS-style Dock Navigation */}
      <DockNavigation activeModule={activeModule} onModuleChange={setActiveModule} />
    </div>
  );
};

export default Index;
