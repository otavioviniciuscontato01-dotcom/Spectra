import { Badge } from "@/components/ui/badge";
import { CheckCircle, Clock, XCircle, DollarSign, Pause, AlertCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type StatusType = "success" | "warning" | "error" | "info" | "primary" | "muted";

interface StatusConfig {
  icon?: LucideIcon;
  label: string;
  type: StatusType;
}

const statusTypeStyles: Record<StatusType, string> = {
  success: "bg-success/20 text-success",
  warning: "bg-warning/20 text-warning",
  error: "bg-error/20 text-error",
  info: "bg-info/20 text-info",
  primary: "bg-primary/20 text-primary",
  muted: "bg-muted text-muted-foreground",
};

// Predefined status configurations
export const clientStatusConfig: Record<string, StatusConfig> = {
  active: { label: "Ativo", type: "success" },
  paused: { label: "Pausado", type: "warning" },
  completed: { label: "Concluído", type: "info" },
  cancelled: { label: "Cancelado", type: "error" },
};

export const paymentStatusConfig: Record<string, StatusConfig> = {
  paid: { icon: CheckCircle, label: "Pago", type: "success" },
  pending: { icon: Clock, label: "Pendente", type: "warning" },
  late: { icon: XCircle, label: "Atrasado", type: "error" },
};

export const expenseStatusConfig: Record<string, StatusConfig> = {
  paid: { icon: CheckCircle, label: "Pago", type: "success" },
  pending: { icon: Clock, label: "Pendente", type: "warning" },
  recurring: { icon: DollarSign, label: "Recorrente", type: "primary" },
  cancelled: { icon: XCircle, label: "Cancelado", type: "error" },
};

export const messageStatusConfig: Record<string, StatusConfig> = {
  sent: { icon: CheckCircle, label: "Enviado", type: "success" },
  pending: { icon: Clock, label: "Pendente", type: "warning" },
  failed: { icon: XCircle, label: "Falhou", type: "error" },
  delivered: { icon: CheckCircle, label: "Entregue", type: "success" },
};

interface StatusBadgeProps {
  status: string;
  config: Record<string, StatusConfig>;
  className?: string;
}

export function StatusBadge({ status, config, className }: StatusBadgeProps) {
  const statusConfig = config[status] || { label: status, type: "muted" as StatusType };
  const Icon = statusConfig.icon;

  return (
    <Badge className={cn(statusTypeStyles[statusConfig.type], className)}>
      {Icon && <Icon className="w-3 h-3 mr-1" />}
      {statusConfig.label}
    </Badge>
  );
}
