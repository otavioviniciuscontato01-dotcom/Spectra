import { useState, useEffect } from "react";
import { Plus, MoreVertical, Edit, Trash2, MessageCircle, Instagram, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/search-input";
import { StatusBadge, clientStatusConfig, paymentStatusConfig } from "@/components/ui/status-badge";
import { LoadingState } from "@/components/ui/loading-state";
import { formatCurrency, formatDate } from "@/hooks/useFormatters";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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

interface Client {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  service: string;
  monthly_value: number;
  duration: number;
  start_date: string;
  instagram?: string;
  status: "active" | "paused" | "completed" | "cancelled";
  payment_status: "paid" | "pending" | "late";
  progress: number;
  notes?: string;
}

const ClientsTab = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Form state
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    instagram: "",
    service: "",
    monthly_value: "",
    duration: "",
    start_date: "",
    status: "active" as Client["status"],
    payment_status: "pending" as Client["payment_status"],
    notes: ""
  });

  useEffect(() => {
    fetchClients();
  }, []);

  const fetchClients = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Você precisa estar logado");
        return;
      }

      const { data, error } = await supabase
        .from("clients")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setClients((data || []) as Client[]);
    } catch (error) {
      console.error("Erro ao buscar clientes:", error);
      toast.error("Erro ao carregar clientes");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveClient = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Você precisa estar logado");
        return;
      }

      const clientData = {
        user_id: user.id,
        name: formData.name,
        phone: formData.phone || null,
        email: formData.email || null,
        instagram: formData.instagram || null,
        service: formData.service,
        monthly_value: parseFloat(formData.monthly_value),
        duration: parseInt(formData.duration),
        start_date: formData.start_date,
        status: formData.status,
        payment_status: formData.payment_status,
        notes: formData.notes || null,
        progress: 0
      };

      if (editingClient) {
        const { error } = await supabase
          .from("clients")
          .update(clientData)
          .eq("id", editingClient.id);

        if (error) throw error;
        toast.success("Cliente atualizado!");
      } else {
        const { error } = await supabase
          .from("clients")
          .insert(clientData);

        if (error) throw error;
        toast.success("Cliente adicionado!");
      }

      setIsDialogOpen(false);
      resetForm();
      fetchClients();
    } catch (error) {
      console.error("Erro ao salvar cliente:", error);
      toast.error("Erro ao salvar cliente");
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    try {
      const { error } = await supabase
        .from("clients")
        .delete()
        .eq("id", clientId);

      if (error) throw error;
      
      toast.success("Cliente removido com sucesso");
      fetchClients();
    } catch (error) {
      console.error("Erro ao deletar cliente:", error);
      toast.error("Erro ao remover cliente");
    }
  };

  const handleEditClient = (client: Client) => {
    setEditingClient(client);
    setFormData({
      name: client.name,
      phone: client.phone || "",
      email: client.email || "",
      instagram: client.instagram || "",
      service: client.service,
      monthly_value: client.monthly_value.toString(),
      duration: client.duration.toString(),
      start_date: client.start_date,
      status: client.status,
      payment_status: client.payment_status,
      notes: client.notes || ""
    });
    setIsDialogOpen(true);
  };

  const handleAddClient = () => {
    setEditingClient(null);
    resetForm();
    setIsDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({
      name: "",
      phone: "",
      email: "",
      instagram: "",
      service: "",
      monthly_value: "",
      duration: "",
      start_date: "",
      status: "active",
      payment_status: "pending",
      notes: ""
    });
  };

  const filteredClients = clients.filter(client =>
    client.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return <LoadingState message="Carregando clientes..." />;
  }

  return (
    <div className="space-y-6">
      {/* Search and Add */}
      <div className="flex items-center gap-4">
        <SearchInput 
          value={searchTerm} 
          onChange={setSearchTerm} 
          placeholder="Buscar clientes..." 
        />
        <Button onClick={handleAddClient} className="gradient-primary hover:opacity-90">
          <Plus className="w-5 h-5 mr-2" />
          Novo Cliente
        </Button>
      </div>

      {/* Clients Table */}
      <div className="glass rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border/30">
                <th className="text-left p-4 font-semibold">Cliente</th>
                <th className="text-left p-4 font-semibold">Serviço</th>
                <th className="text-left p-4 font-semibold">Valor Mensal</th>
                <th className="text-left p-4 font-semibold">Duração</th>
                <th className="text-left p-4 font-semibold">Data Início</th>
                <th className="text-left p-4 font-semibold">Instagram</th>
                <th className="text-left p-4 font-semibold">Status</th>
                <th className="text-center p-4 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredClients.map((client) => (
                <tr
                  key={client.id}
                  className="border-b border-border/10 hover:bg-primary/5 transition-colors"
                >
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center border-2 border-primary/30">
                        <User className="w-6 h-6 text-primary" />
                      </div>
                      <div>
                        <p className="font-semibold">{client.name}</p>
                        <StatusBadge status={client.status} config={clientStatusConfig} />
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <Badge variant="outline" className="border-primary/30">
                      {client.service}
                    </Badge>
                  </td>
                  <td className="p-4">
                    <div>
                      <p className="font-semibold">
                        {formatCurrency(client.monthly_value)}
                      </p>
                      <StatusBadge status={client.payment_status} config={paymentStatusConfig} />
                    </div>
                  </td>
                  <td className="p-4">
                    <div>
                      <Badge className="bg-primary/20 text-primary mb-2">
                        {client.duration} meses
                      </Badge>
                      <Progress value={client.progress} className="h-2" />
                      <p className="text-xs text-muted-foreground mt-1">
                        {client.progress}% concluído
                      </p>
                    </div>
                  </td>
                  <td className="p-4 text-muted-foreground">
                    {formatDate(client.start_date)}
                  </td>
                  <td className="p-4">
                    {client.instagram ? (
                      <a
                        href={`https://instagram.com/${client.instagram.replace("@", "")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-primary hover:text-primary-light transition-colors"
                      >
                        <Instagram className="w-4 h-4" />
                        {client.instagram}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                  <td className="p-4"><StatusBadge status={client.payment_status} config={paymentStatusConfig} /></td>
                  <td className="p-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="hover:bg-primary/10">
                          <MoreVertical className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56 glass-strong border-primary/20">
                        <DropdownMenuItem onClick={() => handleEditClient(client)}>
                          <Edit className="w-4 h-4 mr-2" />
                          Editar Cliente
                        </DropdownMenuItem>
                        
                        {client.phone && (
                          <DropdownMenuItem>
                            <MessageCircle className="w-4 h-4 mr-2" />
                            Abrir WhatsApp
                          </DropdownMenuItem>
                        )}

                        {client.instagram && (
                          <DropdownMenuItem>
                            <Instagram className="w-4 h-4 mr-2" />
                            Ver Instagram
                          </DropdownMenuItem>
                        )}

                        <DropdownMenuSeparator />

                        <DropdownMenuItem
                          onClick={() => handleDeleteClient(client.id)}
                          className="text-error focus:text-error"
                        >
                          <Trash2 className="w-4 h-4 mr-2" />
                          Remover Cliente
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Client Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="glass-strong border-primary/20 max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingClient ? "Editar Cliente" : "Novo Cliente"}
            </DialogTitle>
            <DialogDescription>
              Preencha os dados do cliente abaixo
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Basic Info */}
            <div className="space-y-4">
              <h4 className="font-semibold text-sm text-primary">Informações Básicas</h4>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nome Completo *</Label>
                  <Input 
                    id="name" 
                    placeholder="João Silva" 
                    className="glass" 
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="phone">Telefone</Label>
                  <Input 
                    id="phone" 
                    placeholder="(11) 99999-9999" 
                    className="glass"
                    value={formData.phone}
                    onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input 
                    id="email" 
                    type="email" 
                    placeholder="joao@email.com" 
                    className="glass"
                    value={formData.email}
                    onChange={(e) => setFormData({...formData, email: e.target.value})}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="instagram">Instagram</Label>
                  <Input 
                    id="instagram" 
                    placeholder="@usuario" 
                    className="glass"
                    value={formData.instagram}
                    onChange={(e) => setFormData({...formData, instagram: e.target.value})}
                  />
                </div>
              </div>
            </div>

            {/* Service Info */}
            <div className="space-y-4">
              <h4 className="font-semibold text-sm text-primary">Serviço</h4>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="service">Tipo de Serviço *</Label>
                  <Input 
                    id="service" 
                    placeholder="Ex: Marketing Digital, Design, etc." 
                    className="glass"
                    value={formData.service}
                    onChange={(e) => setFormData({...formData, service: e.target.value})}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="value">Valor Mensal *</Label>
                  <Input 
                    id="value" 
                    placeholder="2500.00" 
                    type="number"
                    className="glass"
                    value={formData.monthly_value}
                    onChange={(e) => setFormData({...formData, monthly_value: e.target.value})}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="duration">Duração (meses) *</Label>
                  <Input 
                    id="duration" 
                    placeholder="Ex: 1, 3, 6, 12" 
                    type="number"
                    min="1"
                    className="glass"
                    value={formData.duration}
                    onChange={(e) => setFormData({...formData, duration: e.target.value})}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="startDate">Data de Início *</Label>
                  <Input 
                    id="startDate" 
                    type="date" 
                    className="glass"
                    value={formData.start_date}
                    onChange={(e) => setFormData({...formData, start_date: e.target.value})}
                  />
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="notes">Observações</Label>
              <Textarea
                id="notes"
                placeholder="Notas adicionais sobre o cliente..."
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
              onClick={handleSaveClient}
            >
              {editingClient ? "Salvar Alterações" : "Adicionar Cliente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientsTab;
