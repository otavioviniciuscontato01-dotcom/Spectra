import { useState, useEffect } from "react";
import { Plus, MoreVertical, Edit, Trash2, TrendingDown, CheckCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { StatusBadge, expenseStatusConfig } from "@/components/ui/status-badge";
import { LoadingState } from "@/components/ui/loading-state";
import { formatCurrency, formatDate } from "@/hooks/useFormatters";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface Expense {
  id: string;
  date: string;
  description: string;
  category: string;
  provider: string;
  payment_method: string;
  value: number;
  status: "paid" | "pending" | "recurring" | "cancelled";
  notes?: string;
}

const ExpensesTab = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [formData, setFormData] = useState({
    date: "",
    description: "",
    category: "",
    provider: "",
    payment_method: "",
    value: "",
    status: "pending" as Expense["status"],
    notes: ""
  });

  useEffect(() => {
    fetchExpenses();
  }, []);

  const fetchExpenses = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Você precisa estar logado");
        return;
      }

      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .eq("user_id", user.id)
        .order("date", { ascending: false });

      if (error) throw error;
      setExpenses((data || []) as Expense[]);
    } catch (error) {
      console.error("Erro ao buscar despesas:", error);
      toast.error("Erro ao carregar despesas");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveExpense = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Você precisa estar logado");
        return;
      }

      const expenseData = {
        user_id: user.id,
        date: formData.date,
        description: formData.description,
        category: formData.category,
        provider: formData.provider || null,
        payment_method: formData.payment_method,
        value: parseFloat(formData.value),
        status: formData.status,
        notes: formData.notes || null,
        has_attachment: false
      };

      if (editingExpense) {
        const { error } = await supabase
          .from("expenses")
          .update(expenseData)
          .eq("id", editingExpense.id);

        if (error) throw error;
        toast.success("Gasto atualizado!");
      } else {
        const { error } = await supabase
          .from("expenses")
          .insert(expenseData);

        if (error) throw error;
        toast.success("Gasto adicionado com sucesso!");
      }
      
      setIsDialogOpen(false);
      setEditingExpense(null);
      resetForm();
      fetchExpenses();
    } catch (error) {
      console.error("Erro ao salvar gasto:", error);
      toast.error("Erro ao salvar gasto");
    }
  };

  const handleEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setFormData({
      date: expense.date,
      description: expense.description,
      category: expense.category,
      provider: expense.provider || "",
      payment_method: expense.payment_method,
      value: expense.value.toString(),
      status: expense.status,
      notes: expense.notes || ""
    });
    setIsDialogOpen(true);
  };

  const handleDeleteExpense = async (expenseId: string) => {
    try {
      const { error } = await supabase
        .from("expenses")
        .delete()
        .eq("id", expenseId);

      if (error) throw error;
      
      toast.success("Gasto removido com sucesso");
      fetchExpenses();
    } catch (error) {
      console.error("Erro ao deletar gasto:", error);
      toast.error("Erro ao remover gasto");
    }
  };

  const resetForm = () => {
    setFormData({
      date: "",
      description: "",
      category: "",
      provider: "",
      payment_method: "",
      value: "",
      status: "pending",
      notes: ""
    });
  };

  const categoryIcons: Record<string, string> = {
    Escritório: "🏢",
    Marketing: "💼",
    Pessoal: "👥",
    Transporte: "🚗",
    Tecnologia: "💻",
    Telefonia: "📞",
    Serviços: "⚡",
    Alimentação: "🍴",
    Impostos: "🏦",
  };

  const getPaymentMethodIcon = (method: string) => {
    const icons: Record<string, string> = {
      Cartão: "💳",
      Débito: "🏦",
      Dinheiro: "💵",
      PIX: "🔄",
      Boleto: "📄",
    };
    return icons[method] || "💳";
  };

  const filteredExpenses = expenses.filter(expense =>
    expense.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    expense.provider?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalExpenses = expenses.reduce((sum, exp) => sum + exp.value, 0);
  const paidExpenses = expenses.filter(e => e.status === "paid").reduce((sum, exp) => sum + exp.value, 0);
  const pendingExpenses = expenses.filter(e => e.status === "pending").reduce((sum, exp) => sum + exp.value, 0);

  if (loading) {
    return <LoadingState message="Carregando despesas..." />;
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass rounded-3xl p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-2xl bg-error/10 flex items-center justify-center">
              <TrendingDown className="w-6 h-6 text-error" />
            </div>
          </div>
          <p className="text-muted-foreground text-sm mb-1">Total Gastos</p>
          <p className="text-3xl font-bold text-error">
            {formatCurrency(totalExpenses)}
          </p>
        </div>

        <div className="glass rounded-3xl p-6">
          <div className="w-12 h-12 rounded-2xl bg-success/10 flex items-center justify-center mb-4">
            <CheckCircle className="w-6 h-6 text-success" />
          </div>
          <p className="text-muted-foreground text-sm mb-1">Gastos Pagos</p>
          <p className="text-3xl font-bold">
            {formatCurrency(paidExpenses)}
          </p>
        </div>

        <div className="glass rounded-3xl p-6">
          <div className="w-12 h-12 rounded-2xl bg-warning/10 flex items-center justify-center mb-4">
            <Clock className="w-6 h-6 text-warning" />
          </div>
          <p className="text-muted-foreground text-sm mb-1">Gastos Pendentes</p>
          <p className="text-3xl font-bold text-warning">
            {formatCurrency(pendingExpenses)}
          </p>
        </div>
      </div>

      {/* Search and Add */}
      <div className="flex items-center gap-4">
        <SearchInput 
          value={searchTerm} 
          onChange={setSearchTerm} 
          placeholder="Buscar gastos..." 
        />
        <Button onClick={() => { setEditingExpense(null); resetForm(); setIsDialogOpen(true); }} className="gradient-primary hover:opacity-90">
          <Plus className="w-5 h-5 mr-2" />
          Novo Gasto
        </Button>
      </div>

      {/* Expenses Table */}
      <div className="glass rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border/30">
                <th className="text-left p-4 font-semibold">Status</th>
                <th className="text-left p-4 font-semibold">Data</th>
                <th className="text-left p-4 font-semibold">Descrição</th>
                <th className="text-left p-4 font-semibold">Categoria</th>
                <th className="text-left p-4 font-semibold">Fornecedor</th>
                <th className="text-left p-4 font-semibold">Pagamento</th>
                <th className="text-left p-4 font-semibold">Valor</th>
                <th className="text-center p-4 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.map((expense) => (
                <tr
                  key={expense.id}
                  className="border-b border-border/10 hover:bg-primary/5 transition-colors"
                >
                  <td className="p-4"><StatusBadge status={expense.status} config={expenseStatusConfig} /></td>
                  <td className="p-4 text-muted-foreground">
                    {formatDate(expense.date)}
                  </td>
                  <td className="p-4">
                    <p className="font-medium">{expense.description}</p>
                  </td>
                  <td className="p-4">
                    <Badge variant="outline" className="border-primary/30">
                      {categoryIcons[expense.category]} {expense.category}
                    </Badge>
                  </td>
                  <td className="p-4 text-muted-foreground">{expense.provider || "-"}</td>
                  <td className="p-4">
                    <span className="text-sm">
                      {getPaymentMethodIcon(expense.payment_method)} {expense.payment_method}
                    </span>
                  </td>
                  <td className="p-4">
                    <p className="font-bold text-error">
                      {formatCurrency(expense.value)}
                    </p>
                  </td>
                  <td className="p-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="hover:bg-primary/10">
                          <MoreVertical className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="glass-strong border-primary/20">
                        <DropdownMenuItem onClick={() => handleEditExpense(expense)}>
                          <Edit className="w-4 h-4 mr-2" />
                          Editar
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem 
                          onClick={() => handleDeleteExpense(expense.id)}
                          className="text-error focus:text-error"
                        >
                          <Trash2 className="w-4 h-4 mr-2" />
                          Excluir
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border/30 bg-card/50">
                <td colSpan={6} className="p-4 text-right font-semibold">
                  Total:
                </td>
                <td className="p-4 font-bold text-xl text-error">
                  {formatCurrency(totalExpenses)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Add Expense Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="glass-strong border-primary/20 max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingExpense ? "Editar Gasto" : "Novo Gasto"}</DialogTitle>
            <DialogDescription>
              {editingExpense ? "Edite os dados do gasto abaixo" : "Adicione um novo gasto ao sistema"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="description">Descrição *</Label>
                <Input 
                  id="description" 
                  placeholder="Ex: Assinatura Canva" 
                  className="glass"
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="value">Valor *</Label>
                <Input 
                  id="value" 
                  placeholder="100.00" 
                  type="number"
                  className="glass"
                  value={formData.value}
                  onChange={(e) => setFormData({...formData, value: e.target.value})}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date">Data *</Label>
                <Input 
                  id="date" 
                  type="date" 
                  className="glass"
                  value={formData.date}
                  onChange={(e) => setFormData({...formData, date: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="category">Categoria *</Label>
                <Select value={formData.category} onValueChange={(val) => setFormData({...formData, category: val})}>
                  <SelectTrigger className="glass">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent className="glass-strong border-primary/20">
                    <SelectItem value="Tecnologia">💻 Tecnologia</SelectItem>
                    <SelectItem value="Marketing">💼 Marketing</SelectItem>
                    <SelectItem value="Escritório">🏢 Escritório</SelectItem>
                    <SelectItem value="Telefonia">📞 Telefonia</SelectItem>
                    <SelectItem value="Transporte">🚗 Transporte</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="status">Status *</Label>
                <Select value={formData.status} onValueChange={(val: Expense["status"]) => setFormData({...formData, status: val})}>
                  <SelectTrigger className="glass">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent className="glass-strong border-primary/20">
                    <SelectItem value="paid">✅ Pago</SelectItem>
                    <SelectItem value="pending">⏳ Pendente</SelectItem>
                    <SelectItem value="recurring">🔄 Recorrente</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="payment">Forma de Pagamento *</Label>
                <Select value={formData.payment_method} onValueChange={(val) => setFormData({...formData, payment_method: val})}>
                  <SelectTrigger className="glass">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent className="glass-strong border-primary/20">
                    <SelectItem value="Cartão">💳 Cartão</SelectItem>
                    <SelectItem value="Débito">🏦 Débito</SelectItem>
                    <SelectItem value="Dinheiro">💵 Dinheiro</SelectItem>
                    <SelectItem value="PIX">🔄 PIX</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="provider">Fornecedor</Label>
              <Input 
                id="provider" 
                placeholder="Nome do fornecedor" 
                className="glass"
                value={formData.provider}
                onChange={(e) => setFormData({...formData, provider: e.target.value})}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Observações</Label>
              <Textarea
                id="notes"
                placeholder="Informações adicionais..."
                className="glass resize-none"
                rows={3}
                value={formData.notes}
                onChange={(e) => setFormData({...formData, notes: e.target.value})}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancelar
            </Button>
            <Button 
              className="gradient-primary"
              onClick={handleSaveExpense}
            >
              Salvar Gasto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ExpensesTab;
