import { useState, useRef, useEffect } from "react";
import { Map, CheckCircle, Download, RefreshCw, Target, Search, Building2, MapPin, Filter, Eye, UserPlus, Save, StopCircle, FolderOpen, Trash2, Edit2, Loader } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type ProspectingState = "idle" | "searching" | "results";

interface Prospect {
  place_id: string;
  name: string;
  address: string;
  phone: string | null;
  rating: number | null;
  total_reviews: number;
  website: string | null;
}

interface SavedList {
  id: string;
  name: string;
  niche: string;
  city: string;
  prospects: Prospect[];
  created_at: string;
}

const ProspectingModule = () => {
  const [state, setState] = useState<ProspectingState>("idle");
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [filteredProspects, setFilteredProspects] = useState<Prospect[]>([]);
  const [leadLimit, setLeadLimit] = useState([50]);
  const [niche, setNiche] = useState("");
  const [city, setCity] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [showSaveListDialog, setShowSaveListDialog] = useState(false);
  const [listName, setListName] = useState("");
  const [selectedProspect, setSelectedProspect] = useState<Prospect | null>(null);
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  
  // Filtros
  const [filterByPhone, setFilterByPhone] = useState(false);
  const [filterByWebsite, setFilterByWebsite] = useState(false);
  const [minRating, setMinRating] = useState([0]);

  // Listas salvas
  const [savedLists, setSavedLists] = useState<SavedList[]>([]);
  const [showLoadListDialog, setShowLoadListDialog] = useState(false);
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editingListName, setEditingListName] = useState("");
  const [listSearchQuery, setListSearchQuery] = useState("");
  const [isLoadingLists, setIsLoadingLists] = useState(false);

  // Dados do cliente para adicionar
  const [clientData, setClientData] = useState({
    service: "",
    monthly_value: "",
    duration: "",
    start_date: new Date().toISOString().split('T')[0],
    email: "",
    instagram: ""
  });

  // Carregar listas salvas do banco
  const loadSavedLists = async () => {
    setIsLoadingLists(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('prospecting_lists')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      const lists: SavedList[] = (data || []).map(item => ({
        id: item.id,
        name: item.name,
        niche: item.niche,
        city: item.city,
        prospects: (item.prospects as unknown) as Prospect[],
        created_at: item.created_at
      }));
      
      setSavedLists(lists);
    } catch (error) {
      console.error('Erro ao carregar listas:', error);
    } finally {
      setIsLoadingLists(false);
    }
  };

  useEffect(() => {
    loadSavedLists();
  }, []);

  // Filtrar listas por busca
  const filteredSavedLists = savedLists.filter(list => 
    list.name.toLowerCase().includes(listSearchQuery.toLowerCase()) ||
    list.niche.toLowerCase().includes(listSearchQuery.toLowerCase()) ||
    list.city.toLowerCase().includes(listSearchQuery.toLowerCase())
  );

  const handleSearch = async () => {
    if (!niche.trim() || !city.trim()) {
      toast.error("Preencha o nicho e a cidade");
      return;
    }

    const query = `${niche.trim()} em ${city.trim()}`;
    setState("searching");
    abortControllerRef.current = new AbortController();
    
    try {
      const { data, error } = await supabase.functions.invoke('google-maps-search', {
        body: { 
          query: query,
          radius: 50000, // Aumentado para 50km
          maxResults: leadLimit[0]
        }
      });

      if (abortControllerRef.current?.signal.aborted) {
        setState("idle");
        return;
      }

      if (error) throw error;

      if (data.error) {
        toast.error(data.error, {
          description: data.details || "Verifique a configuração da API do Google Maps"
        });
        setState("idle");
        return;
      }

      const foundLeads = data.results || [];
      setProspects(foundLeads);
      setFilteredProspects(foundLeads);
      setState("results");
      
      const message = foundLeads.length < leadLimit[0]
        ? `${foundLeads.length} leads encontrados (máximo disponível)`
        : `${foundLeads.length} leads extraídos!`;
      
      toast.success(message, {
        description: "Os leads foram salvos automaticamente"
      });
    } catch (error) {
      if (abortControllerRef.current?.signal.aborted) {
        setState("idle");
        return;
      }
      console.error('Erro na busca:', error);
      toast.error("Erro ao buscar leads", {
        description: "Verifique se a API do Google Maps está configurada corretamente"
      });
      setState("idle");
    }
  };

  const handleStopSearch = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setState("idle");
    toast.info("Busca cancelada");
  };

  const applyFilters = () => {
    let filtered = [...prospects];

    if (filterByPhone) {
      filtered = filtered.filter(p => p.phone && p.phone.trim() !== '');
    }

    if (filterByWebsite) {
      filtered = filtered.filter(p => p.website && p.website.trim() !== '');
    }

    if (minRating[0] > 0) {
      filtered = filtered.filter(p => p.rating && p.rating >= minRating[0]);
    }

    setFilteredProspects(filtered);
    
    if (filtered.length !== prospects.length) {
      toast.info(`${filtered.length} de ${prospects.length} leads após filtros`);
    }
  };

  const handleDownload = () => {
    const extractCity = (address: string) => {
      const parts = address.split(',').map(p => p.trim());
      if (parts.length >= 2) {
        return parts[parts.length - 2];
      }
      return city;
    };

    const headers = [
      'Nome da Empresa',
      'Telefone',
      'Endereço Completo',
      'Cidade',
      'Avaliação (0-5)',
      'Total de Avaliações',
      'Website',
      'Nicho',
      'Data da Extração'
    ];
    
    const rows = filteredProspects.map(p => [
      p.name,
      p.phone || 'Não disponível',
      p.address,
      extractCity(p.address),
      p.rating?.toString() || 'Sem avaliação',
      p.total_reviews.toString(),
      p.website || 'Não disponível',
      niche,
      new Date().toLocaleDateString('pt-BR')
    ]);

    const BOM = '\uFEFF';
    const csv = BOM + [
      headers.join(';'),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(';'))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `leads_${niche.toLowerCase().replace(/\s+/g, '_')}_${city.toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();

    toast.success(`${filteredProspects.length} leads baixados com sucesso!`, {
      description: "Arquivo CSV salvo com todos os dados"
    });
  };

  const handleNewSearch = () => {
    setState("idle");
    setProspects([]);
    setFilteredProspects([]);
    setNiche("");
    setCity("");
    setFilterByPhone(false);
    setFilterByWebsite(false);
    setMinRating([0]);
  };

  const handleSaveList = async () => {
    if (!listName.trim()) {
      toast.error("Digite um nome para a lista");
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Usuário não autenticado");
        return;
      }

      const { error } = await supabase.from('prospecting_lists').insert([{
        user_id: user.id,
        name: listName,
        niche,
        city,
        prospects: JSON.parse(JSON.stringify(filteredProspects))
      }]);

      if (error) throw error;
      
      toast.success(`Lista "${listName}" salva com ${filteredProspects.length} leads!`);
      setShowSaveListDialog(false);
      setListName("");
      loadSavedLists();
    } catch (error) {
      console.error('Erro ao salvar lista:', error);
      toast.error("Erro ao salvar lista");
    }
  };

  const handleLoadList = (list: SavedList) => {
    setNiche(list.niche);
    setCity(list.city);
    setProspects(list.prospects);
    setFilteredProspects(list.prospects);
    setState("results");
    setShowLoadListDialog(false);
    toast.success(`Lista "${list.name}" carregada com ${list.prospects.length} leads!`);
  };

  const handleDeleteList = async (listId: string) => {
    try {
      const { error } = await supabase
        .from('prospecting_lists')
        .delete()
        .eq('id', listId);

      if (error) throw error;
      
      setSavedLists(lists => lists.filter(l => l.id !== listId));
      toast.success("Lista excluída");
    } catch (error) {
      console.error('Erro ao excluir lista:', error);
      toast.error("Erro ao excluir lista");
    }
  };

  const handleRenameList = async (listId: string, newName: string) => {
    try {
      const { error } = await supabase
        .from('prospecting_lists')
        .update({ name: newName })
        .eq('id', listId);

      if (error) throw error;
      
      setSavedLists(lists => lists.map(l => 
        l.id === listId ? { ...l, name: newName } : l
      ));
      toast.success("Lista renomeada");
    } catch (error) {
      console.error('Erro ao renomear lista:', error);
      toast.error("Erro ao renomear lista");
    }
  };

  const handleExportAllLists = () => {
    if (savedLists.length === 0) {
      toast.error("Nenhuma lista salva para exportar");
      return;
    }

    const headers = [
      'Lista',
      'Nome da Empresa',
      'Telefone',
      'Endereço Completo',
      'Cidade',
      'Avaliação',
      'Total de Avaliações',
      'Website',
      'Nicho',
      'Data da Lista'
    ];

    const allRows: string[][] = [];
    
    savedLists.forEach(list => {
      list.prospects.forEach(p => {
        const cityPart = p.address.split(',').slice(-2, -1)[0]?.trim() || list.city;
        allRows.push([
          list.name,
          p.name,
          p.phone || 'Não disponível',
          p.address,
          cityPart,
          p.rating?.toString() || 'Sem avaliação',
          p.total_reviews.toString(),
          p.website || 'Não disponível',
          list.niche,
          new Date(list.created_at).toLocaleDateString('pt-BR')
        ]);
      });
    });

    const BOM = '\uFEFF';
    const csv = BOM + [
      headers.join(';'),
      ...allRows.map(row => row.map(cell => `"${cell}"`).join(';'))
    ].join('\n');

    const totalLeads = savedLists.reduce((acc, l) => acc + l.prospects.length, 0);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `todas_listas_${savedLists.length}_listas_${totalLeads}_leads_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();

    toast.success(`${totalLeads} leads de ${savedLists.length} listas exportados!`);
  };

  const handleAddToClients = (prospect: Prospect) => {
    setSelectedProspect(prospect);
    setClientData({
      service: niche,
      monthly_value: "",
      duration: "",
      start_date: new Date().toISOString().split('T')[0],
      email: "",
      instagram: ""
    });
    setShowAddClientDialog(true);
  };

  const handleSaveClient = async () => {
    if (!selectedProspect) return;

    if (!clientData.service || !clientData.monthly_value || !clientData.duration) {
      toast.error("Preencha os campos obrigatórios");
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Usuário não autenticado");
        return;
      }

      const { error } = await supabase.from('clients').insert({
        user_id: user.id,
        name: selectedProspect.name,
        phone: selectedProspect.phone,
        email: clientData.email || null,
        instagram: clientData.instagram || null,
        service: clientData.service,
        monthly_value: parseFloat(clientData.monthly_value),
        duration: parseInt(clientData.duration),
        start_date: clientData.start_date,
        status: 'active',
        payment_status: 'pending'
      });

      if (error) throw error;

      toast.success(`${selectedProspect.name} adicionado como cliente!`);
      setShowAddClientDialog(false);
      setSelectedProspect(null);
    } catch (error) {
      console.error('Erro ao adicionar cliente:', error);
      toast.error("Erro ao adicionar cliente");
    }
  };

  return (
    <div className="container max-w-full mx-auto px-6 py-4 h-[calc(100vh-120px)] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="mb-6 text-center flex-shrink-0">
        <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-primary via-primary-light to-primary bg-clip-text text-transparent">
          Prospecção Inteligente
        </h1>
        <p className="text-muted-foreground">
          Extraia leads diretamente do Google Maps
        </p>
      </div>

      {/* Search Form */}
      <div className="glass-strong rounded-3xl p-8 mb-6 space-y-6 flex-shrink-0">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Nicho */}
          <div className="space-y-3">
            <Label className="flex items-center gap-2 text-sm font-semibold">
              <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                <Building2 className="w-4 h-4 text-primary" />
              </div>
              Nicho / Segmento
            </Label>
            <Input
              placeholder="Ex: Restaurantes, Pet shops, Academias..."
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              className="h-12 bg-background/50 border-primary/20 text-base"
              disabled={state === "searching"}
            />
          </div>

          {/* Cidade */}
          <div className="space-y-3">
            <Label className="flex items-center gap-2 text-sm font-semibold">
              <div className="w-8 h-8 rounded-xl bg-info/10 flex items-center justify-center">
                <MapPin className="w-4 h-4 text-info" />
              </div>
              Cidade / Local
            </Label>
            <Input
              placeholder="Ex: São Paulo, Curitiba, Rio de Janeiro..."
              value={city}
              onChange={(e) => setCity(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              className="h-12 bg-background/50 border-primary/20 text-base"
              disabled={state === "searching"}
            />
          </div>

          {/* Quantidade */}
          <div className="space-y-3">
            <Label className="flex items-center gap-2 text-sm font-semibold">
              <div className="w-8 h-8 rounded-xl bg-success/10 flex items-center justify-center">
                <Target className="w-4 h-4 text-success" />
              </div>
              Quantidade de Leads
            </Label>
            <div className="space-y-2">
              <div className="h-12 bg-background/50 border border-primary/20 rounded-xl flex items-center justify-center">
                <span className="text-3xl font-bold text-primary">{leadLimit[0]}</span>
              </div>
              <Slider
                value={leadLimit}
                onValueChange={setLeadLimit}
                min={10}
                max={100}
                step={10}
                className="w-full"
                disabled={state === "searching"}
              />
            </div>
          </div>
        </div>

        {/* Search Button */}
        <div className="flex gap-4">
          <Button
            onClick={handleSearch}
            disabled={state === "searching"}
            className="flex-1 h-14 text-lg gradient-primary hover:opacity-90 animate-glow"
            size="lg"
          >
            {state === "searching" ? (
              <>
                <RefreshCw className="w-5 h-5 mr-2 animate-spin" />
                Buscando leads...
              </>
            ) : (
              <>
                <Search className="w-5 h-5 mr-2" />
                Buscar Leads
              </>
            )}
          </Button>
          
          {state === "searching" && (
            <Button
              onClick={handleStopSearch}
              variant="destructive"
              className="h-14 px-8"
              size="lg"
            >
              <StopCircle className="w-5 h-5 mr-2" />
              Parar
            </Button>
          )}
        </div>
      </div>

      {/* Saved Lists Section - Always Visible */}
      <div className="glass rounded-2xl p-4 mb-4 flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-primary" />
            Listas Salvas {savedLists.length > 0 && `(${savedLists.length})`}
          </h3>
          {savedLists.length > 0 && (
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => setShowLoadListDialog(true)}
              className="text-xs"
            >
              Ver todas
            </Button>
          )}
        </div>
        {isLoadingLists ? (
          <div className="flex items-center justify-center py-4">
            <Loader className="w-5 h-5 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">Carregando listas...</span>
          </div>
        ) : savedLists.length === 0 ? (
          <div className="text-center py-4 border border-dashed border-border/50 rounded-xl">
            <p className="text-sm text-muted-foreground">Nenhuma lista salva</p>
            <p className="text-xs text-muted-foreground mt-1">Faça uma busca e salve para usar depois</p>
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {savedLists.slice(0, 5).map((list) => (
              <div
                key={list.id}
                onClick={() => handleLoadList(list)}
                className="flex-shrink-0 p-3 rounded-xl bg-muted/30 border border-border/50 hover:border-primary/50 cursor-pointer transition-all hover:scale-[1.02] min-w-[180px]"
              >
                <p className="font-medium text-sm truncate">{list.name}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {list.prospects.length} leads • {list.niche}
                </p>
              </div>
            ))}
            {savedLists.length > 5 && (
              <div
                onClick={() => setShowLoadListDialog(true)}
                className="flex-shrink-0 p-3 rounded-xl bg-primary/10 border border-primary/30 hover:bg-primary/20 cursor-pointer transition-all flex items-center justify-center min-w-[100px]"
              >
                <p className="text-sm text-primary font-medium">+{savedLists.length - 5} mais</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Results Section - Scrollable */}
      <div className="flex-1 overflow-y-auto space-y-4 min-h-0">
        {state === "results" && prospects.length > 0 && (
          <>
            {/* Filters Section */}
            <div className="glass rounded-3xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold flex items-center gap-2">
                  <Filter className="w-5 h-5 text-primary" />
                  Filtros de Exportação
                </h3>
                <Button
                  onClick={applyFilters}
                  variant="outline"
                  size="sm"
                  className="border-primary/20"
                >
                  Aplicar Filtros
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Filtro por Telefone */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-accent/5 border border-border/50">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                      📱
                    </div>
                    <div>
                      <Label className="font-semibold">Tem Telefone</Label>
                      <p className="text-xs text-muted-foreground">
                        {prospects.filter(p => p.phone).length} leads
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={filterByPhone}
                    onCheckedChange={setFilterByPhone}
                  />
                </div>

                {/* Filtro por Website */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-accent/5 border border-border/50">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-info/10 flex items-center justify-center">
                      🌐
                    </div>
                    <div>
                      <Label className="font-semibold">Tem Website</Label>
                      <p className="text-xs text-muted-foreground">
                        {prospects.filter(p => p.website).length} leads
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={filterByWebsite}
                    onCheckedChange={setFilterByWebsite}
                  />
                </div>

                {/* Filtro por Avaliação */}
                <div className="p-4 rounded-2xl bg-accent/5 border border-border/50">
                  <Label className="font-semibold mb-3 block">
                    Avaliação Mínima: ⭐ {minRating[0].toFixed(1)}
                  </Label>
                  <Slider
                    value={minRating}
                    onValueChange={setMinRating}
                    min={0}
                    max={5}
                    step={0.5}
                    className="w-full"
                  />
                  <div className="flex justify-between mt-1 text-xs text-muted-foreground">
                    <span>0</span>
                    <span>2.5</span>
                    <span>5</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 p-4 rounded-2xl bg-primary/5 border border-primary/20">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold">Leads após filtros:</p>
                    <p className="text-sm text-muted-foreground">
                      {filteredProspects.length} de {prospects.length} leads selecionados
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => setShowSaveListDialog(true)}
                      variant="outline"
                      className="border-primary/20"
                    >
                      <Save className="w-4 h-4 mr-2" />
                      Salvar Lista
                    </Button>
                    {filteredProspects.length > 0 && (
                      <Button
                        onClick={() => setShowPreview(true)}
                        className="gradient-primary"
                      >
                        <Eye className="w-4 h-4 mr-2" />
                        Visualizar CSV
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Results Card */}
            <div className="glass-strong rounded-3xl p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-success/10 flex items-center justify-center">
                    <CheckCircle className="w-7 h-7 text-success" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-bold text-foreground">Busca Concluída!</h3>
                    <p className="text-muted-foreground">
                      {prospects.length} leads encontrados para <span className="text-primary font-medium">{niche}</span> em <span className="text-info font-medium">{city}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    onClick={handleDownload}
                    size="lg"
                    className="gradient-primary hover:opacity-90 transition-all animate-glow h-12"
                  >
                    <Download className="w-5 h-5 mr-2" />
                    Baixar CSV ({filteredProspects.length})
                  </Button>

                  <Button
                    onClick={handleNewSearch}
                    variant="outline"
                    size="lg"
                    className="border-primary/20 hover:border-primary hover:bg-primary/10 h-12"
                  >
                    <RefreshCw className="w-5 h-5 mr-2" />
                    Nova Busca
                  </Button>
                </div>
              </div>

              {/* Preview Table - Draggable/Scrollable */}
              <div className="rounded-2xl overflow-hidden border border-border/50">
                <div className="overflow-auto max-h-[400px] cursor-grab active:cursor-grabbing">
                  <table className="w-full min-w-[800px]">
                    <thead className="glass-strong sticky top-0 z-10">
                      <tr className="text-left border-b-2 border-primary/20">
                        <th className="p-4 font-semibold">Nome</th>
                        <th className="p-4 font-semibold">Telefone</th>
                        <th className="p-4 font-semibold">Endereço</th>
                        <th className="p-4 font-semibold text-center">Avaliação</th>
                        <th className="p-4 font-semibold text-center">Website</th>
                        <th className="p-4 font-semibold text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/30">
                      {filteredProspects.map((prospect) => (
                        <tr key={prospect.place_id} className="hover:bg-accent/5 transition-colors">
                          <td className="p-4 font-medium">{prospect.name}</td>
                          <td className="p-4 text-muted-foreground">
                            {prospect.phone || <span className="text-warning text-xs">Sem telefone</span>}
                          </td>
                          <td className="p-4 text-sm text-muted-foreground max-w-md truncate">
                            {prospect.address}
                          </td>
                          <td className="p-4 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <span className="font-semibold">{prospect.rating || 'N/A'}</span>
                              <span className="text-xs text-muted-foreground">({prospect.total_reviews})</span>
                            </div>
                          </td>
                          <td className="p-4 text-center">
                            {prospect.website ? (
                              <span className="text-success text-xs">✓ Sim</span>
                            ) : (
                              <span className="text-muted-foreground text-xs">✗ Não</span>
                            )}
                          </td>
                          <td className="p-4 text-center">
                            <Button
                              onClick={() => handleAddToClients(prospect)}
                              size="sm"
                              variant="ghost"
                              className="text-primary hover:bg-primary/10"
                            >
                              <UserPlus className="w-4 h-4 mr-1" />
                              Cliente
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Empty State */}
        {state === "idle" && (
          <div className="flex-1 flex items-center justify-center min-h-[300px]">
            <div className="text-center space-y-4">
              <div className="w-20 h-20 rounded-3xl bg-primary/10 flex items-center justify-center mx-auto">
                <Map className="w-10 h-10 text-primary" />
              </div>
              <h3 className="text-2xl font-semibold">Pronto para prospectar?</h3>
              <p className="text-muted-foreground max-w-md">
                Preencha o nicho e a cidade acima para começar a extrair leads automaticamente do Google Maps.
              </p>
              {savedLists.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => setShowLoadListDialog(true)}
                  className="border-primary/20"
                >
                  <FolderOpen className="w-4 h-4 mr-2" />
                  Carregar Lista Salva ({savedLists.length})
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* CSV Preview Dialog */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Prévia do CSV</DialogTitle>
            <DialogDescription>
              Revise os dados antes de baixar ({filteredProspects.length} leads)
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background">
                <tr className="border-b">
                  <th className="p-2 text-left">Nome</th>
                  <th className="p-2 text-left">Telefone</th>
                  <th className="p-2 text-left">Cidade</th>
                  <th className="p-2 text-left">Avaliação</th>
                  <th className="p-2 text-left">Website</th>
                </tr>
              </thead>
              <tbody>
                {filteredProspects.map((p) => (
                  <tr key={p.place_id} className="border-b border-border/30">
                    <td className="p-2">{p.name}</td>
                    <td className="p-2">{p.phone || '-'}</td>
                    <td className="p-2">{p.address.split(',').slice(-2, -1)[0]?.trim() || city}</td>
                    <td className="p-2">{p.rating || '-'}</td>
                    <td className="p-2">{p.website ? '✓' : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPreview(false)}>
              Fechar
            </Button>
            <Button onClick={handleDownload} className="gradient-primary">
              <Download className="w-4 h-4 mr-2" />
              Baixar CSV
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save List Dialog */}
      <Dialog open={showSaveListDialog} onOpenChange={setShowSaveListDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Salvar Lista de Prospecção</DialogTitle>
            <DialogDescription>
              Salve esta lista com {filteredProspects.length} leads para usar depois
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome da Lista</Label>
              <Input
                placeholder="Ex: Restaurantes São Paulo - Janeiro"
                value={listName}
                onChange={(e) => setListName(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveListDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveList} className="gradient-primary">
              <Save className="w-4 h-4 mr-2" />
              Salvar Lista
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Client Dialog */}
      <Dialog open={showAddClientDialog} onOpenChange={setShowAddClientDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adicionar como Cliente</DialogTitle>
            <DialogDescription>
              {selectedProspect?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Serviço *</Label>
              <Input
                placeholder="Ex: Gestão de Redes Sociais"
                value={clientData.service}
                onChange={(e) => setClientData({ ...clientData, service: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Valor Mensal (R$) *</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={clientData.monthly_value}
                  onChange={(e) => setClientData({ ...clientData, monthly_value: e.target.value })}
                />
              </div>
              <div>
                <Label>Duração (meses) *</Label>
                <Input
                  type="number"
                  placeholder="1"
                  value={clientData.duration}
                  onChange={(e) => setClientData({ ...clientData, duration: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>Data de Início</Label>
              <Input
                type="date"
                value={clientData.start_date}
                onChange={(e) => setClientData({ ...clientData, start_date: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  placeholder="email@exemplo.com"
                  value={clientData.email}
                  onChange={(e) => setClientData({ ...clientData, email: e.target.value })}
                />
              </div>
              <div>
                <Label>Instagram</Label>
                <Input
                  placeholder="@usuario"
                  value={clientData.instagram}
                  onChange={(e) => setClientData({ ...clientData, instagram: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddClientDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveClient} className="gradient-primary">
              <UserPlus className="w-4 h-4 mr-2" />
              Adicionar Cliente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Load List Dialog */}
      <Dialog open={showLoadListDialog} onOpenChange={setShowLoadListDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Listas de Prospecção Salvas</DialogTitle>
            <DialogDescription>
              {savedLists.length} listas • {savedLists.reduce((acc, l) => acc + l.prospects.length, 0)} leads no total
            </DialogDescription>
          </DialogHeader>
          
          {savedLists.length > 0 && (
            <>
              <Input
                placeholder="Buscar por nome, nicho ou cidade..."
                value={listSearchQuery}
                onChange={(e) => setListSearchQuery(e.target.value)}
                className="h-10"
              />
              <Button onClick={handleExportAllLists} variant="outline" className="w-full border-primary/30">
                <Download className="w-4 h-4 mr-2" />
                Exportar Todas as Listas (CSV Consolidado)
              </Button>
            </>
          )}
          
          <div className="space-y-3 max-h-[350px] overflow-y-auto">
            {savedLists.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                Nenhuma lista salva ainda
              </p>
            ) : filteredSavedLists.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                Nenhuma lista encontrada para "{listSearchQuery}"
              </p>
            ) : (
              filteredSavedLists.map((list) => (
                <div
                  key={list.id}
                  className="p-4 rounded-xl bg-muted/30 border border-border/50 hover:border-primary/30 transition-colors"
                >
                  {editingListId === list.id ? (
                    <div className="flex gap-2">
                      <Input
                        value={editingListName}
                        onChange={(e) => setEditingListName(e.target.value)}
                        className="flex-1 h-9"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleRenameList(list.id, editingListName);
                            setEditingListId(null);
                          }
                          if (e.key === 'Escape') setEditingListId(null);
                        }}
                      />
                      <Button
                        size="sm"
                        onClick={() => {
                          handleRenameList(list.id, editingListName);
                          setEditingListId(null);
                        }}
                      >
                        Salvar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingListId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <div className="flex-1 cursor-pointer" onClick={() => handleLoadList(list)}>
                        <h4 className="font-medium">{list.name}</h4>
                        <p className="text-sm text-muted-foreground">
                          {list.niche} em {list.city} • {list.prospects.length} leads
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Salva em {new Date(list.created_at).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingListId(list.id);
                            setEditingListName(list.name);
                          }}
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleLoadList(list)}
                          className="gradient-primary"
                        >
                          <FolderOpen className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-500 hover:bg-red-500/10"
                          onClick={() => handleDeleteList(list.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowLoadListDialog(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ProspectingModule;
