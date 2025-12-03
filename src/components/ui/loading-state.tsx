import { Loader } from "lucide-react";
import { cn } from "@/lib/utils";

interface LoadingStateProps {
  message?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}

const sizeStyles = {
  sm: "h-32",
  md: "py-8",
  lg: "min-h-[300px]",
};

const spinnerSizes = {
  sm: "w-6 h-6",
  md: "w-8 h-8",
  lg: "w-12 h-12",
};

export function LoadingState({ 
  message = "Carregando...", 
  className,
  size = "md" 
}: LoadingStateProps) {
  return (
    <div className={cn(
      "flex flex-col items-center justify-center gap-3",
      sizeStyles[size],
      className
    )}>
      <Loader className={cn("animate-spin text-primary", spinnerSizes[size])} />
      <p className="text-muted-foreground text-sm">{message}</p>
    </div>
  );
}

// Simple inline loading spinner
export function LoadingSpinner({ className }: { className?: string }) {
  return <Loader className={cn("w-4 h-4 animate-spin", className)} />;
}
