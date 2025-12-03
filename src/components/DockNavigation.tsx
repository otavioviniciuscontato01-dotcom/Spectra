import { Map, MessageCircle, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

interface DockNavigationProps {
  activeModule: "prospecting" | "whatsapp" | "management";
  onModuleChange: (module: "prospecting" | "whatsapp" | "management") => void;
}

const DockNavigation = ({ activeModule, onModuleChange }: DockNavigationProps) => {
  const navItems = [
    { id: "prospecting" as const, icon: Map, label: "Prospecção" },
    { id: "whatsapp" as const, icon: MessageCircle, label: "WhatsApp" },
    { id: "management" as const, icon: BarChart3, label: "Gestão" },
  ];

  return (
    <nav className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 animate-slide-up">
      <div className="glass-strong rounded-[24px] px-8 py-5 shadow-lg">
        <div className="flex items-center gap-12">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            
            return (
              <button
                key={item.id}
                onClick={() => onModuleChange(item.id)}
                className={cn(
                  "relative group transition-all duration-300",
                  "hover:scale-125",
                  isActive && "scale-110"
                )}
                aria-label={item.label}
              >
                {/* Active Indicator */}
                {isActive && (
                  <div className="absolute -top-7 left-1/2 -translate-x-1/2 w-8 h-1 bg-primary rounded-full animate-glow" />
                )}
                
                {/* Icon */}
                <div
                  className={cn(
                    "p-3 rounded-2xl transition-all duration-300",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-glow"
                      : "text-muted-foreground hover:text-primary hover:bg-primary/10"
                  )}
                >
                  <Icon className="w-7 h-7" />
                </div>

                {/* Tooltip */}
                <div className="absolute -top-14 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                  <div className="bg-card text-card-foreground px-3 py-1.5 rounded-lg text-sm whitespace-nowrap shadow-md">
                    {item.label}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};

export default DockNavigation;
