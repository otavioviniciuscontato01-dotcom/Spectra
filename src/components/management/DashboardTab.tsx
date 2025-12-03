import { useEffect, useState, useMemo } from "react";
import { TrendingUp, Users, TrendingDown, MessageSquare, CheckCircle2, AlertCircle, Clock, Calendar } from "lucide-react";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/hooks/useFormatters";

type PeriodFilter = 1 | 3 | 6 | 12;

const DashboardTab = () => {
  const [whatsappStats, setWhatsappStats] = useState({
    total: 0,
    delivered: 0,
    pending: 0,
    failed: 0
  });
  const [clients, setClients] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>(6);

  useEffect(() => {
    loadData();
    
    // Real-time updates
    const messagesChannel = supabase
      .channel('whatsapp_messages_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_messages' }, () => {
        loadWhatsappStats();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(messagesChannel);
    };
  }, []);

  const loadData = async () => {
    await Promise.all([
      loadWhatsappStats(),
      loadClients(),
      loadExpenses()
    ]);
  };

  const loadWhatsappStats = async () => {
    const { data: messages } = await supabase
      .from('whatsapp_messages')
      .select('status');
    
    if (messages) {
      setWhatsappStats({
        total: messages.length,
        delivered: messages.filter(m => m.status === 'delivered').length,
        pending: messages.filter(m => m.status === 'pending').length,
        failed: messages.filter(m => m.status === 'error').length
      });
    }
  };

  const loadClients = async () => {
    const { data } = await supabase
      .from('clients')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (data) setClients(data);
  };

  const loadExpenses = async () => {
    const { data } = await supabase
      .from('expenses')
      .select('*')
      .order('date', { ascending: false });
    
    if (data) setExpenses(data);
  };

  // Get date cutoff based on period filter
  const getDateCutoff = (months: number) => {
    const date = new Date();
    date.setMonth(date.getMonth() - months);
    return date;
  };

  // Filter data based on period
  const filteredClients = useMemo(() => {
    const cutoff = getDateCutoff(periodFilter);
    return clients.filter(c => new Date(c.created_at) >= cutoff);
  }, [clients, periodFilter]);

  const filteredExpenses = useMemo(() => {
    const cutoff = getDateCutoff(periodFilter);
    return expenses.filter(e => new Date(e.date) >= cutoff);
  }, [expenses, periodFilter]);

  const totalRevenue = filteredClients.reduce((sum, c) => sum + Number(c.monthly_value || 0) * c.duration, 0);
  const totalExpenses = filteredExpenses.reduce((sum, e) => sum + Number(e.value || 0), 0);
  const activeClients = filteredClients.filter(c => c.status === 'active').length;

  const statsCards = [
    {
      title: "Receita Total",
      value: `R$ ${totalRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      change: `${clients.length} contratos`,
      icon: TrendingUp,
      color: "success",
    },
    {
      title: "Clientes Ativos",
      value: activeClients.toString(),
      change: `${clients.length} total`,
      icon: Users,
      color: "primary",
    },
    {
      title: "Despesas Totais",
      value: `R$ ${totalExpenses.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
      change: `${expenses.length} registros`,
      icon: TrendingDown,
      color: "error",
    },
    {
      title: "Mensagens Enviadas",
      value: whatsappStats.total.toString(),
      change: `${whatsappStats.delivered} entregues`,
      icon: MessageSquare,
      color: "info",
    },
  ];

  // Calculate closed deals by month from clients
  const closedDealsData = useMemo(() => {
    const monthsMap: Record<string, number> = {};
    filteredClients.forEach(client => {
      const date = new Date(client.created_at);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (!monthsMap[key]) monthsMap[key] = 0;
      monthsMap[key] += 1;
    });
    return Object.entries(monthsMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-periodFilter)
      .map(([key, deals]) => {
        const [year, month] = key.split('-');
        const date = new Date(parseInt(year), parseInt(month) - 1);
        return { month: date.toLocaleDateString('pt-BR', { month: 'short' }), deals };
      });
  }, [filteredClients, periodFilter]);

  // Calculate service distribution from clients
  const serviceColors = ['#8B5CF6', '#6D28D9', '#10B981', '#3B82F6', '#F59E0B', '#EF4444'];
  const serviceDistribution = useMemo(() => {
    const serviceMap: Record<string, number> = {};
    filteredClients.forEach(client => {
      const service = client.service || 'Outros';
      if (!serviceMap[service]) serviceMap[service] = 0;
      serviceMap[service] += 1;
    });
    return Object.entries(serviceMap).map(([name, value], index) => ({
      name,
      value,
      color: serviceColors[index % serviceColors.length]
    }));
  }, [filteredClients]);

  // Calculate revenue vs expenses by month - combining both data sources
  const revenueVsExpenses = useMemo(() => {
    const monthsData: Record<string, { receita: number; despesa: number }> = {};
    
    // Add client revenue by start_date month
    filteredClients.forEach(client => {
      const date = new Date(client.start_date);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (!monthsData[key]) monthsData[key] = { receita: 0, despesa: 0 };
      monthsData[key].receita += Number(client.monthly_value || 0) * Number(client.duration || 1);
    });
    
    // Add expenses by date
    filteredExpenses.forEach(expense => {
      const date = new Date(expense.date);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (!monthsData[key]) monthsData[key] = { receita: 0, despesa: 0 };
      monthsData[key].despesa += Number(expense.value || 0);
    });
    
    return Object.entries(monthsData)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-periodFilter)
      .map(([key, data]) => {
        const [year, month] = key.split('-');
        const date = new Date(parseInt(year), parseInt(month) - 1);
        return {
          month: date.toLocaleDateString('pt-BR', { month: 'short' }),
          receita: data.receita,
          despesa: data.despesa
        };
      });
  }, [filteredClients, filteredExpenses, periodFilter]);

  // Calculate contract duration distribution
  const contractDuration = useMemo(() => {
    const durationMap: Record<string, number> = {
      "1 mês": 0,
      "3 meses": 0,
      "6 meses": 0,
      "12+ meses": 0
    };
    
    filteredClients.forEach(client => {
      const duration = Number(client.duration) || 1;
      if (duration === 1) durationMap["1 mês"] += 1;
      else if (duration <= 3) durationMap["3 meses"] += 1;
      else if (duration <= 6) durationMap["6 meses"] += 1;
      else durationMap["12+ meses"] += 1;
    });
    
    return Object.entries(durationMap)
      .filter(([_, count]) => count > 0)
      .map(([duration, count]) => ({ duration, count }));
  }, [filteredClients]);

  // Calculate MRR (Monthly Recurring Revenue) evolution with trend line
  const mrrData = useMemo(() => {
    const monthsMap: Record<string, number> = {};
    const cutoff = getDateCutoff(periodFilter);
    
    // Generate all months in the period
    const now = new Date();
    for (let i = periodFilter - 1; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      monthsMap[key] = 0;
    }
    
    // Calculate MRR for each month based on active clients
    clients.forEach(client => {
      const startDate = new Date(client.start_date);
      const endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + (client.duration || 1));
      
      Object.keys(monthsMap).forEach(key => {
        const [year, month] = key.split('-');
        const monthDate = new Date(parseInt(year), parseInt(month) - 1, 15);
        
        if (monthDate >= startDate && monthDate <= endDate) {
          monthsMap[key] += Number(client.monthly_value || 0);
        }
      });
    });
    
    const data = Object.entries(monthsMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, mrr], index) => {
        const [year, month] = key.split('-');
        const date = new Date(parseInt(year), parseInt(month) - 1);
        return { 
          month: date.toLocaleDateString('pt-BR', { month: 'short' }), 
          mrr,
          index
        };
      });
    
    // Calculate trend line (linear regression)
    if (data.length > 1) {
      const n = data.length;
      const sumX = data.reduce((sum, d) => sum + d.index, 0);
      const sumY = data.reduce((sum, d) => sum + d.mrr, 0);
      const sumXY = data.reduce((sum, d) => sum + d.index * d.mrr, 0);
      const sumX2 = data.reduce((sum, d) => sum + d.index * d.index, 0);
      
      const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
      const intercept = (sumY - slope * sumX) / n;
      
      return data.map(d => ({
        ...d,
        tendencia: Math.max(0, intercept + slope * d.index)
      }));
    }
    
    return data.map(d => ({ ...d, tendencia: d.mrr }));
  }, [clients, periodFilter]);

  // Calculate financial health metrics
  const monthlyRevenue = filteredClients.filter(c => c.status === 'active').reduce((sum, c) => sum + Number(c.monthly_value || 0), 0);
  const profitMargin = totalRevenue > 0 ? ((totalRevenue - totalExpenses) / totalRevenue * 100) : 0;
  const breakEven = totalExpenses;
  const workingCapital = totalRevenue - totalExpenses;
  const roi = totalExpenses > 0 ? ((totalRevenue - totalExpenses) / totalExpenses * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Period Filter */}
      <div className="flex items-center justify-between glass rounded-2xl p-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-primary" />
          <span className="font-medium">Período:</span>
        </div>
        <div className="flex gap-2">
          {([1, 3, 6, 12] as PeriodFilter[]).map((period) => (
            <Button
              key={period}
              variant={periodFilter === period ? "default" : "outline"}
              size="sm"
              onClick={() => setPeriodFilter(period)}
              className={periodFilter === period ? "bg-primary text-primary-foreground" : ""}
            >
              {period === 1 ? '1 mês' : `${period} meses`}
            </Button>
          ))}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statsCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.title} className="glass rounded-3xl p-6 hover-lift">
              <div className="flex items-start justify-between mb-4">
                <div className={cn(
                  "w-12 h-12 rounded-2xl flex items-center justify-center",
                  stat.color === "success" && "bg-success/10",
                  stat.color === "primary" && "bg-primary/10",
                  stat.color === "error" && "bg-error/10",
                  stat.color === "info" && "bg-info/10"
                )}>
                  <Icon className={cn(
                    "w-6 h-6",
                    stat.color === "success" && "text-success",
                    stat.color === "primary" && "text-primary",
                    stat.color === "error" && "text-error",
                    stat.color === "info" && "text-info"
                  )} />
                </div>
                <span className={cn(
                  "text-sm font-medium",
                  stat.color === "success" && "text-success",
                  stat.color === "primary" && "text-primary",
                  stat.color === "error" && "text-error",
                  stat.color === "info" && "text-info"
                )}>
                  {stat.change}
                </span>
              </div>
              <p className="text-muted-foreground text-sm mb-1">{stat.title}</p>
              <p className="text-3xl font-bold">{stat.value}</p>
            </div>
          );
        })}
      </div>

      {/* WhatsApp Campaign Stats */}
      <div className="glass rounded-3xl p-6">
        <h3 className="text-xl font-semibold mb-6 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-primary" />
          Status das Mensagens WhatsApp
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-4 rounded-2xl bg-accent/5">
            <MessageSquare className="w-8 h-8 mx-auto mb-2 text-primary" />
            <p className="text-2xl font-bold">{whatsappStats.total}</p>
            <p className="text-xs text-muted-foreground">Total</p>
          </div>
          <div className="text-center p-4 rounded-2xl bg-success/5">
            <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-success" />
            <p className="text-2xl font-bold text-success">{whatsappStats.delivered}</p>
            <p className="text-xs text-muted-foreground">Entregues</p>
          </div>
          <div className="text-center p-4 rounded-2xl bg-warning/5">
            <Clock className="w-8 h-8 mx-auto mb-2 text-warning" />
            <p className="text-2xl font-bold text-warning">{whatsappStats.pending}</p>
            <p className="text-xs text-muted-foreground">Pendentes</p>
          </div>
          <div className="text-center p-4 rounded-2xl bg-error/5">
            <AlertCircle className="w-8 h-8 mx-auto mb-2 text-error" />
            <p className="text-2xl font-bold text-error">{whatsappStats.failed}</p>
            <p className="text-xs text-muted-foreground">Falharam</p>
          </div>
        </div>
        {whatsappStats.total > 0 && (
          <div className="mt-4 p-4 rounded-2xl bg-primary/5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Taxa de Entrega</span>
              <span className="text-lg font-bold text-primary">
                {((whatsappStats.delivered / whatsappStats.total) * 100).toFixed(1)}%
              </span>
            </div>
            <div className="w-full bg-background rounded-full h-2">
              <div 
                className="bg-gradient-to-r from-primary to-primary-light h-2 rounded-full transition-all"
                style={{ width: `${(whatsappStats.delivered / whatsappStats.total) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Closed Deals Chart */}
        <div className="glass rounded-3xl p-6">
          <h3 className="text-xl font-semibold mb-6">Negócios Fechados</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={closedDealsData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis dataKey="month" stroke="#888" />
              <YAxis stroke="#888" />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: "hsl(var(--card))", 
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "12px"
                }}
              />
              <Line 
                type="monotone" 
                dataKey="deals" 
                stroke="#8B5CF6" 
                strokeWidth={3}
                dot={{ fill: "#8B5CF6", r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Service Distribution */}
        <div className="glass rounded-3xl p-6">
          <h3 className="text-xl font-semibold mb-6">Distribuição por Serviço</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={serviceDistribution}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
              >
                {serviceDistribution.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: "hsl(var(--card))", 
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "12px"
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Revenue vs Expenses */}
        <div className="glass rounded-3xl p-6">
          <h3 className="text-xl font-semibold mb-6">Receita vs Despesas</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={revenueVsExpenses}>
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis dataKey="month" stroke="#888" />
              <YAxis stroke="#888" />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: "hsl(var(--card))", 
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "12px"
                }}
              />
              <Legend />
              <Bar dataKey="receita" fill="#10B981" name="Receita" radius={[8, 8, 0, 0]} />
              <Bar dataKey="despesa" fill="#EF4444" name="Despesa" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Contract Duration */}
        <div className="glass rounded-3xl p-6">
          <h3 className="text-xl font-semibold mb-6">Duração dos Contratos</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={contractDuration} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis type="number" stroke="#888" />
              <YAxis dataKey="duration" type="category" stroke="#888" />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: "hsl(var(--card))", 
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "12px"
                }}
              />
              <Bar dataKey="count" fill="#8B5CF6" radius={[0, 8, 8, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* MRR Evolution Chart */}
      <div className="glass rounded-3xl p-6">
        <h3 className="text-xl font-semibold mb-6 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-primary" />
          Evolução do MRR (Receita Recorrente Mensal)
        </h3>
        <ResponsiveContainer width="100%" height={350}>
          <LineChart data={mrrData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#333" />
            <XAxis dataKey="month" stroke="#888" />
            <YAxis 
              stroke="#888" 
              tickFormatter={(value) => `R$ ${(value / 1000).toFixed(0)}k`}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: "hsl(var(--card))", 
                border: "1px solid hsl(var(--border))",
                borderRadius: "12px"
              }}
              formatter={(value: number) => [`R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, '']}
            />
            <Legend />
            <Line 
              type="monotone" 
              dataKey="mrr" 
              name="MRR"
              stroke="#10B981" 
              strokeWidth={3}
              dot={{ fill: "#10B981", r: 6 }}
            />
            <Line 
              type="monotone" 
              dataKey="tendencia" 
              name="Linha de Tendência"
              stroke="#8B5CF6" 
              strokeWidth={2}
              strokeDasharray="5 5"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-3 rounded-xl bg-success/10">
            <p className="text-lg font-bold text-success">
              R$ {(mrrData[mrrData.length - 1]?.mrr || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-muted-foreground">MRR Atual</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-primary/10">
            <p className="text-lg font-bold text-primary">
              R$ {(mrrData.reduce((sum, d) => sum + d.mrr, 0) / mrrData.length || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-muted-foreground">Média MRR</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-info/10">
            <p className="text-lg font-bold text-info">
              R$ {Math.max(...mrrData.map(d => d.mrr), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-muted-foreground">MRR Máximo</p>
          </div>
          <div className="text-center p-3 rounded-xl bg-warning/10">
            <p className="text-lg font-bold text-warning">
              {mrrData.length > 1 && mrrData[0].mrr > 0
                ? `${(((mrrData[mrrData.length - 1]?.mrr || 0) - mrrData[0].mrr) / mrrData[0].mrr * 100).toFixed(1)}%`
                : '0%'}
            </p>
            <p className="text-xs text-muted-foreground">Crescimento</p>
          </div>
        </div>
      </div>

      {/* Health Metrics */}
      <div className="glass rounded-3xl p-6">
        <h3 className="text-xl font-semibold mb-6">Métricas de Saúde Financeira</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="text-center">
            <p className="text-3xl font-bold text-success mb-2">{profitMargin.toFixed(1)}%</p>
            <p className="text-muted-foreground text-sm">Margem de Lucro</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-primary mb-2">R$ {breakEven.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            <p className="text-muted-foreground text-sm">Ponto de Equilíbrio</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-info mb-2">R$ {workingCapital.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
            <p className="text-muted-foreground text-sm">Capital de Giro</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-warning mb-2">{roi.toFixed(1)}%</p>
            <p className="text-muted-foreground text-sm">ROI</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardTab;
