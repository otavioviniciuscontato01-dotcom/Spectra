import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import spectraLogo from "@/assets/spectra-logo.png";

const Welcome = () => {
  const navigate = useNavigate();
  const [showLogo, setShowLogo] = useState(false);
  const [showName, setShowName] = useState(false);
  const [showButton, setShowButton] = useState(false);

  useEffect(() => {
    setTimeout(() => setShowLogo(true), 200);
    setTimeout(() => setShowName(true), 700);
    setTimeout(() => setShowButton(true), 1000);
  }, []);

  const handleStart = () => {
    navigate("/login");
  };

  return (
    <div className="min-h-screen w-full bg-black relative overflow-hidden flex items-center justify-center">
      {/* Main Content */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-6">
        {/* Logo */}
        <div
          className={`mb-8 transition-all duration-700 ${
            showLogo ? "opacity-100 scale-100" : "opacity-0 scale-95"
          }`}
        >
          <div className="relative">            
            <img
              src={spectraLogo}
              alt="Spectra"
              className="relative w-80 h-80 object-contain drop-shadow-2xl"
              style={{
                filter: "drop-shadow(0 0 50px rgba(139, 92, 246, 0.5))",
              }}
            />
          </div>
        </div>

        {/* Platform Name */}
        <div
          className={`mb-4 transition-all duration-500 ${
            showName ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
          }`}
        >
          <p className="text-2xl text-muted-foreground">
            Prospecção inteligente para Freelancers
          </p>
        </div>

        {/* Start Button */}
        <div
          className={`mt-12 transition-all duration-500 ${
            showButton ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
          }`}
        >
          <Button
            onClick={handleStart}
            size="lg"
            className="gradient-primary hover:opacity-90 transition-all hover-scale text-lg px-12 h-16 rounded-xl shadow-2xl group"
          >
            Iniciar
            <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Welcome;
