import { useState, useEffect, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader, MessageSquare, QrCode, Send, Wifi, WifiOff, Clock, Upload, History, StopCircle, CheckCircle, XCircle, BarChart3, Play, RotateCcw, Edit2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface WhatsAppSession {
  connected: boolean;
  phoneNumber?: string;
}

interface CampaignSettings {
  minInterval: number;
  maxInterval: number;
  batchSize: number;
  batchPause: number;
  randomize: boolean;
}

interface Recipient {
  phone: string;
  name?: string;
  company?: string;
  address?: string;
}

interface CampaignHistory {
  id: string;
  campaign_name: string;
  created_at: string;
  total: number;
  sent: number;
  failed: number;
  pending: number;
  message: string;
  recipients: { phone: string; name: string | null; status: string }[];
}

const WhatsAppModule = () => {
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [session, setSession] = useState<WhatsAppSession>({ connected: false });
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const shouldStopRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Campaign data
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [message, setMessage] = useState("");
  const [campaignProgress, setCampaignProgress] = useState({ sent: 0, total: 0, failed: 0 });
  const [currentRecipient, setCurrentRecipient] = useState<string>("");
  
  // Campaign history
  const [campaignHistory, setCampaignHistory] = useState<CampaignHistory[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  
  // Continue campaign dialog
  const [showContinueDialog, setShowContinueDialog] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<CampaignHistory | null>(null);
  const [continueMode, setContinueMode] = useState<'continue' | 'restart'>('continue');
  const [editedMessage, setEditedMessage] = useState("");
  
  // Settings
  const [settings, setSettings] = useState<CampaignSettings>({
    minInterval: 15,
    maxInterval: 30,
    batchSize: 10,
    batchPause: 5,
    randomize: true
  });

  useEffect(() => {
    checkSession();
    loadCampaignHistory();
  }, []);

  const checkSession = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("whatsapp-session", {
        body: { action: "status" }
      });
      if (error) throw error;
      if (data?.connected) {
        setSession({ connected: true, phoneNumber: data.phoneNumber });
      }
    } catch (error) {
      console.error("Error checking session:", error);
    }
  };

  const loadCampaignHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('whatsapp_messages')
        .select('campaign_name, created_at, status, message, recipient_phone, recipient_name')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const campaigns = new Map<string, CampaignHistory>();
      data?.forEach(msg => {
        const key = msg.campaign_name || 'Sem nome';
        if (!campaigns.has(key)) {
          campaigns.set(key, {
            id: key,
            campaign_name: key,
            created_at: msg.created_at || '',
            total: 0,
            sent: 0,
            failed: 0,
            pending: 0,
            message: msg.message || '',
            recipients: []
          });
        }
        const campaign = campaigns.get(key)!;
        campaign.total++;
        campaign.recipients.push({
          phone: msg.recipient_phone,
          name: msg.recipient_name,
          status: msg.status || 'pending'
        });
        if (msg.status === 'sent') campaign.sent++;
        else if (msg.status === 'failed') campaign.failed++;
        else campaign.pending++;
      });

      setCampaignHistory(Array.from(campaigns.values()).slice(0, 10));
    } catch (error) {
      console.error("Error loading history:", error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const connectWhatsApp = async () => {
    setIsLoading(true);
    setQrCode(null);
    try {
      const { data, error } = await supabase.functions.invoke("whatsapp-session", {
        body: { action: "connect" }
      });
      if (error) throw error;
      if (data?.qr) {
        setQrCode(data.qr);
        toast.info("Escaneie o QR code com seu WhatsApp");
        pollForConnection();
      } else if (data?.connected) {
        setSession({ connected: true, phoneNumber: data.phoneNumber });
        toast.success("WhatsApp conectado!");
      }
    } catch (error) {
      console.error("Error connecting:", error);
      toast.error("Erro ao conectar WhatsApp");
    } finally {
      setIsLoading(false);
    }
  };

  const pollForConnection = () => {
    const interval = setInterval(async () => {
      try {
        const { data } = await supabase.functions.invoke("whatsapp-session", {
          body: { action: "status" }
        });
        if (data?.connected) {
          setSession({ connected: true, phoneNumber: data.phoneNumber });
          setQrCode(null);
          clearInterval(interval);
          toast.success("WhatsApp conectado com sucesso!");
        }
      } catch (error) {
        console.error("Error polling status:", error);
      }
    }, 3000);
    setTimeout(() => clearInterval(interval), 120000);
  };

  const disconnectWhatsApp = async () => {
    try {
      const { error } = await supabase.functions.invoke("whatsapp-session", {
        body: { action: "disconnect" }
      });
      if (error) throw error;
      setSession({ connected: false });
      toast.success("WhatsApp desconectado");
    } catch (error) {
      console.error("Error disconnecting:", error);
      toast.error("Erro ao desconectar");
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.csv')) {
      toast.error("Por favor, selecione um arquivo CSV");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split('\n').map(line => line.trim()).filter(line => line);
      
      if (lines.length < 2) {
        toast.error("CSV vazio ou sem dados");
        return;
      }

      const delimiter = lines[0].includes(';') ? ';' : ',';
      const headerParts = lines[0].split(delimiter).map(col => col.toLowerCase().trim());
      const finalNameIndex = headerParts.findIndex(h => h.includes('nome') || h.includes('empresa'));
      const finalPhoneIndex = headerParts.findIndex(h => h.includes('telefone') || h.includes('phone') || h.includes('fone'));
      const finalAddressIndex = headerParts.findIndex(h => h.includes('endereco') || h.includes('endereço') || h.includes('address'));

      if (finalPhoneIndex === -1) {
        toast.error("Coluna de telefone não encontrada no CSV");
        return;
      }

      const parsedRecipients: Recipient[] = [];
      
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(delimiter).map(col => col.trim());
        const phone = finalPhoneIndex !== -1 ? cols[finalPhoneIndex] : '';
        
        if (phone && phone.match(/\d+/)) {
          parsedRecipients.push({
            phone: phone.replace(/\D/g, ''),
            name: finalNameIndex !== -1 ? cols[finalNameIndex] : undefined,
            company: finalNameIndex !== -1 ? cols[finalNameIndex] : undefined,
            address: finalAddressIndex !== -1 ? cols[finalAddressIndex] : undefined,
          });
        }
      }

      setRecipients(parsedRecipients);
      toast.success(`${parsedRecipients.length} contatos importados!`);
    };

    reader.onerror = () => toast.error("Erro ao ler arquivo CSV");
    reader.readAsText(file);
  };

  const stopCampaign = () => {
    shouldStopRef.current = true;
    toast.info("Parando campanha...");
  };

  const openContinueDialog = (campaign: CampaignHistory, mode: 'continue' | 'restart') => {
    setSelectedCampaign(campaign);
    setContinueMode(mode);
    setEditedMessage(campaign.message);
    setShowContinueDialog(true);
  };

  const executeContinueCampaign = async () => {
    if (!selectedCampaign || !editedMessage.trim()) {
      toast.error("Mensagem não pode estar vazia");
      return;
    }

    setShowContinueDialog(false);
    
    // Filtrar destinatários baseado no modo
    let targetRecipients: Recipient[];
    if (continueMode === 'continue') {
      // Continuar de onde parou - apenas pendentes e falhos
      targetRecipients = selectedCampaign.recipients
        .filter(r => r.status !== 'sent')
        .map(r => ({ phone: r.phone, name: r.name || undefined }));
    } else {
      // Reiniciar - todos os destinatários
      targetRecipients = selectedCampaign.recipients
        .map(r => ({ phone: r.phone, name: r.name || undefined }));
    }

    if (targetRecipients.length === 0) {
      toast.info("Não há destinatários para enviar");
      return;
    }

    // Configurar e iniciar campanha
    setRecipients(targetRecipients);
    setMessage(editedMessage);
    
    // Executar o envio
    await sendCampaignWithRecipients(targetRecipients, editedMessage, 
      `${selectedCampaign.campaign_name} (${continueMode === 'continue' ? 'Continuação' : 'Remarketing'})`
    );
  };

  const sendCampaignWithRecipients = async (targetRecipients: Recipient[], targetMessage: string, campaignName: string) => {
    setIsSending(true);
    shouldStopRef.current = false;
    setCampaignProgress({ sent: 0, total: targetRecipients.length, failed: 0 });

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Usuário não autenticado");
        setIsSending(false);
        return;
      }

      let sent = 0;
      let failed = 0;

      for (let i = 0; i < targetRecipients.length; i++) {
        if (shouldStopRef.current) {
          toast.warning(`Campanha parada. ${sent} mensagens enviadas.`);
          break;
        }

        const recipient = targetRecipients[i];
        setCurrentRecipient(recipient.name || recipient.phone);

        try {
          await supabase.from('whatsapp_messages').insert({
            user_id: user.id,
            recipient_phone: recipient.phone,
            recipient_name: recipient.name,
            message: targetMessage,
            status: 'pending',
            campaign_name: campaignName
          });

          const { data, error } = await supabase.functions.invoke("whatsapp-send", {
            body: {
              recipients: [recipient],
              message: targetMessage,
              settings: {
                ...settings,
                interval: settings.randomize 
                  ? Math.floor(Math.random() * (settings.maxInterval - settings.minInterval + 1)) + settings.minInterval
                  : settings.minInterval
              }
            }
          });

          if (error) throw error;

          if (data?.progress?.sent > 0) {
            sent++;
            await supabase.from('whatsapp_messages')
              .update({ status: 'sent', sent_at: new Date().toISOString() })
              .eq('recipient_phone', recipient.phone)
              .eq('campaign_name', campaignName);
          } else {
            failed++;
            await supabase.from('whatsapp_messages')
              .update({ status: 'failed', error_message: data?.error || 'Falha no envio' })
              .eq('recipient_phone', recipient.phone)
              .eq('campaign_name', campaignName);
          }
        } catch (err) {
          failed++;
          console.error('Erro ao enviar para:', recipient.phone, err);
        }

        setCampaignProgress({ sent, total: targetRecipients.length, failed });

        if (i < targetRecipients.length - 1 && !shouldStopRef.current) {
          const interval = settings.randomize 
            ? Math.floor(Math.random() * (settings.maxInterval - settings.minInterval + 1)) + settings.minInterval
            : settings.minInterval;
          await new Promise(resolve => setTimeout(resolve, interval * 1000));
        }

        if ((i + 1) % settings.batchSize === 0 && i < targetRecipients.length - 1 && !shouldStopRef.current) {
          toast.info(`Pausando por ${settings.batchPause} minutos...`);
          await new Promise(resolve => setTimeout(resolve, settings.batchPause * 60 * 1000));
        }
      }

      if (!shouldStopRef.current) {
        if (failed > 0) {
          toast.warning(`Campanha concluída: ${sent} enviados, ${failed} falharam`);
        } else {
          toast.success(`Campanha concluída! ${sent} mensagens enviadas`);
        }
      }

      loadCampaignHistory();
    } catch (error) {
      console.error("Error sending campaign:", error);
      toast.error("Erro ao enviar campanha");
    } finally {
      setIsSending(false);
      shouldStopRef.current = false;
      setCurrentRecipient("");
    }
  };

  const sendCampaign = async () => {
    if (!message.trim() || recipients.length === 0) {
      toast.error("Preencha a mensagem e importe os destinatários");
      return;
    }
    const campaignName = `Campanha ${new Date().toLocaleString('pt-BR')}`;
    await sendCampaignWithRecipients(recipients, message, campaignName);
  };

  return (
    <div className="h-full flex flex-col gap-6 p-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            WhatsApp
          </h1>
          <p className="text-muted-foreground mt-2">Disparo automatizado de mensagens</p>
        </div>

        <div className="flex items-center gap-4">
          {session.connected ? (
            <>
              <div className="flex items-center gap-2 glass px-4 py-2 rounded-xl">
                <Wifi className="w-4 h-4 text-green-500" />
                <span className="text-sm">{session.phoneNumber || "Conectado"}</span>
              </div>
              <Button onClick={disconnectWhatsApp} variant="outline">
                Desconectar
              </Button>
            </>
          ) : (
            <Button onClick={connectWhatsApp} disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader className="w-4 h-4 mr-2 animate-spin" />
                  Conectando...
                </>
              ) : (
                <>
                  <QrCode className="w-4 h-4 mr-2" />
                  Conectar WhatsApp
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* QR Code Section */}
      {qrCode && (
        <Card className="glass animate-fade-in">
          <div className="p-8 flex flex-col items-center gap-4">
            <h3 className="text-xl font-semibold">Escaneie o QR Code</h3>
            <div className="p-4 bg-white rounded-2xl">
              <img src={qrCode} alt="QR Code" className="w-64 h-64" />
            </div>
            <p className="text-sm text-muted-foreground text-center max-w-md">
              Abra o WhatsApp no seu celular, vá em Dispositivos Conectados e escaneie este código
            </p>
          </div>
        </Card>
      )}

      {/* Main Content */}
      {session.connected && !qrCode && (
        <Tabs defaultValue="campaign" className="flex-1 flex flex-col">
          <TabsList className="glass w-fit mx-auto">
            <TabsTrigger value="campaign" className="gap-2">
              <Send className="w-4 h-4" />
              Nova Campanha
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-2">
              <History className="w-4 h-4" />
              Histórico
            </TabsTrigger>
          </TabsList>

          <TabsContent value="campaign" className="flex-1 mt-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full">
              {/* Message Composer */}
              <Card className="glass flex flex-col">
                <div className="p-6 border-b border-border/50">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-primary" />
                    Compor Mensagem
                  </h3>
                </div>

                <div className="p-6 flex-1 flex flex-col gap-4">
                  {/* Recipients Import */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-base font-medium">Destinatários</Label>
                      <input ref={fileInputRef} type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
                      <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                        <Upload className="w-4 h-4 mr-2" />
                        Importar CSV
                      </Button>
                    </div>
                    
                    {recipients.length > 0 ? (
                      <div className="border border-border/50 rounded-lg overflow-hidden">
                        <div className="bg-muted/30 px-4 py-2 border-b border-border/50 flex items-center justify-between">
                          <span className="text-sm font-medium">{recipients.length} contatos</span>
                          <Button variant="ghost" size="sm" onClick={() => setRecipients([])} className="text-xs h-7">Limpar</Button>
                        </div>
                        <div className="max-h-28 overflow-y-auto">
                          <table className="w-full text-sm">
                            <tbody>
                              {recipients.slice(0, 4).map((r, i) => (
                                <tr key={i} className="border-t border-border/30">
                                  <td className="px-4 py-1.5 text-muted-foreground">{r.name || '-'}</td>
                                  <td className="px-4 py-1.5 font-mono text-xs">{r.phone}</td>
                                </tr>
                              ))}
                              {recipients.length > 4 && (
                                <tr className="border-t border-border/30">
                                  <td colSpan={2} className="px-4 py-1.5 text-center text-muted-foreground text-xs">
                                    +{recipients.length - 4} mais...
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ) : (
                      <div className="border border-dashed border-border/50 rounded-lg p-4 text-center">
                        <Upload className="w-6 h-6 mx-auto text-muted-foreground mb-2" />
                        <p className="text-sm text-muted-foreground">Importe o CSV da Prospecção</p>
                      </div>
                    )}
                  </div>

                  {/* Message */}
                  <div className="flex-1 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-base font-medium">Mensagem</Label>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="sm" className="text-xs h-7 px-2" onClick={() => setMessage(prev => prev + '{nome}')}>+Nome</Button>
                        <Button variant="ghost" size="sm" className="text-xs h-7 px-2" onClick={() => setMessage(prev => prev + '{empresa}')}>+Empresa</Button>
                        <Button variant="ghost" size="sm" className="text-xs h-7 px-2" onClick={() => setMessage(prev => prev + '{endereco}')}>+Endereço</Button>
                      </div>
                    </div>
                    <Textarea
                      placeholder="Olá {nome}, tudo bem?"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="flex-1 resize-none min-h-[100px]"
                    />
                    <p className="text-xs text-muted-foreground">{message.length} caracteres</p>
                  </div>

                  {isSending ? (
                    <Button onClick={stopCampaign} variant="destructive" size="lg" className="w-full">
                      <StopCircle className="w-4 h-4 mr-2" />
                      Parar Campanha
                    </Button>
                  ) : (
                    <Button onClick={sendCampaign} disabled={isSending} className="w-full" size="lg">
                      <Send className="w-4 h-4 mr-2" />
                      Iniciar Campanha
                    </Button>
                  )}
                </div>
              </Card>

              {/* Settings & Progress */}
              <div className="flex flex-col gap-6">
                <Card className="glass">
                  <div className="p-6 border-b border-border/50">
                    <h3 className="text-lg font-semibold flex items-center gap-2">
                      <Clock className="w-5 h-5 text-primary" />
                      Configurações de Segurança
                    </h3>
                  </div>

                  <div className="p-6 space-y-6">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label>Intervalo entre mensagens (segundos)</Label>
                        <Switch checked={settings.randomize} onCheckedChange={(checked) => setSettings({ ...settings, randomize: checked })} />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label className="text-xs text-muted-foreground">Mínimo</Label>
                          <Input type="number" min={5} max={120} value={settings.minInterval} onChange={(e) => setSettings({ ...settings, minInterval: parseInt(e.target.value) || 15 })} className="h-10" />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">Máximo</Label>
                          <Input type="number" min={5} max={120} value={settings.maxInterval} onChange={(e) => setSettings({ ...settings, maxInterval: parseInt(e.target.value) || 30 })} className="h-10" disabled={!settings.randomize} />
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {settings.randomize ? `Aleatório: ${settings.minInterval}s - ${settings.maxInterval}s` : `Fixo: ${settings.minInterval}s`}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <Label>Tamanho do lote</Label>
                        <span className="text-sm text-muted-foreground">{settings.batchSize} msgs</span>
                      </div>
                      <Slider value={[settings.batchSize]} onValueChange={([value]) => setSettings({ ...settings, batchSize: value })} min={5} max={50} step={5} />
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <Label>Pausa entre lotes</Label>
                        <span className="text-sm text-muted-foreground">{settings.batchPause} min</span>
                      </div>
                      <Slider value={[settings.batchPause]} onValueChange={([value]) => setSettings({ ...settings, batchPause: value })} min={1} max={60} step={1} />
                      <p className="text-xs text-muted-foreground">Máximo: 1 hora</p>
                    </div>
                  </div>
                </Card>

                {isSending && (
                  <Card className="glass animate-fade-in border-primary/30">
                    <div className="p-6">
                      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <Loader className="w-5 h-5 animate-spin text-primary" />
                        Campanha em Andamento
                      </h3>
                      {currentRecipient && (
                        <p className="text-sm text-muted-foreground mb-4">
                          Enviando para: <span className="text-foreground font-medium">{currentRecipient}</span>
                        </p>
                      )}
                      <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-4 text-center">
                          <div className="p-3 rounded-xl bg-muted/30">
                            <p className="text-2xl font-bold text-foreground">{campaignProgress.total}</p>
                            <p className="text-xs text-muted-foreground">Total</p>
                          </div>
                          <div className="p-3 rounded-xl bg-green-500/10">
                            <p className="text-2xl font-bold text-green-500">{campaignProgress.sent}</p>
                            <p className="text-xs text-muted-foreground">Enviadas</p>
                          </div>
                          <div className="p-3 rounded-xl bg-red-500/10">
                            <p className="text-2xl font-bold text-red-500">{campaignProgress.failed}</p>
                            <p className="text-xs text-muted-foreground">Falhas</p>
                          </div>
                        </div>
                        <div className="w-full bg-secondary rounded-full h-3 overflow-hidden">
                          <div className="bg-primary h-full transition-all duration-300" style={{ width: `${campaignProgress.total > 0 ? ((campaignProgress.sent + campaignProgress.failed) / campaignProgress.total) * 100 : 0}%` }} />
                        </div>
                        <p className="text-xs text-center text-muted-foreground">
                          {Math.round(((campaignProgress.sent + campaignProgress.failed) / campaignProgress.total) * 100 || 0)}% concluído
                        </p>
                      </div>
                    </div>
                  </Card>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="history" className="flex-1 mt-6">
            <Card className="glass h-full">
              <div className="p-6 border-b border-border/50">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-primary" />
                  Histórico de Campanhas
                </h3>
                <p className="text-sm text-muted-foreground mt-1">Continue de onde parou ou faça remarketing</p>
              </div>

              <div className="p-6 overflow-y-auto max-h-[calc(100vh-400px)]">
                {isLoadingHistory ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader className="w-8 h-8 animate-spin text-primary" />
                  </div>
                ) : campaignHistory.length === 0 ? (
                  <div className="text-center py-12">
                    <History className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">Nenhuma campanha enviada ainda</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {campaignHistory.map((campaign) => (
                      <div key={campaign.id} className="p-4 rounded-xl bg-muted/30 border border-border/50">
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <h4 className="font-medium">{campaign.campaign_name}</h4>
                            <span className="text-xs text-muted-foreground">
                              {new Date(campaign.created_at).toLocaleDateString('pt-BR')} às {new Date(campaign.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            {campaign.pending > 0 && (
                              <Button size="sm" variant="outline" onClick={() => openContinueDialog(campaign, 'continue')} className="gap-1">
                                <Play className="w-3 h-3" />
                                Continuar ({campaign.pending})
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => openContinueDialog(campaign, 'restart')} className="gap-1">
                              <RotateCcw className="w-3 h-3" />
                              Remarketing
                            </Button>
                          </div>
                        </div>
                        
                        <div className="grid grid-cols-4 gap-3 text-center mb-3">
                          <div className="flex items-center gap-2">
                            <MessageSquare className="w-4 h-4 text-muted-foreground" />
                            <span className="text-sm">{campaign.total} total</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4 text-green-500" />
                            <span className="text-sm text-green-500">{campaign.sent} enviadas</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <XCircle className="w-4 h-4 text-red-500" />
                            <span className="text-sm text-red-500">{campaign.failed} falhas</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-yellow-500" />
                            <span className="text-sm text-yellow-500">{campaign.pending} pendentes</span>
                          </div>
                        </div>
                        
                        <div className="w-full bg-secondary rounded-full h-2 overflow-hidden mb-3">
                          <div className="bg-green-500 h-full" style={{ width: `${campaign.total > 0 ? (campaign.sent / campaign.total) * 100 : 0}%` }} />
                        </div>
                        
                        <div className="p-3 bg-background/50 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">Mensagem:</p>
                          <p className="text-sm line-clamp-2">{campaign.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* Empty State */}
      {!session.connected && !qrCode && !isLoading && (
        <Card className="glass flex-1 flex items-center justify-center">
          <div className="text-center max-w-md p-8">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <WifiOff className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-xl font-semibold mb-2">WhatsApp não conectado</h3>
            <p className="text-muted-foreground mb-6">Conecte seu WhatsApp para começar a enviar mensagens em massa.</p>
            <Button onClick={connectWhatsApp} size="lg">
              <QrCode className="w-4 h-4 mr-2" />
              Conectar Agora
            </Button>
          </div>
        </Card>
      )}

      {/* Continue Campaign Dialog */}
      <Dialog open={showContinueDialog} onOpenChange={setShowContinueDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {continueMode === 'continue' ? (
                <>
                  <Play className="w-5 h-5 text-primary" />
                  Continuar Campanha
                </>
              ) : (
                <>
                  <RotateCcw className="w-5 h-5 text-primary" />
                  Remarketing
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {continueMode === 'continue' 
                ? `Enviar para ${selectedCampaign?.pending || 0} contatos pendentes/com falha`
                : `Reenviar para todos os ${selectedCampaign?.total || 0} contatos`
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Mensagem</Label>
                <Edit2 className="w-4 h-4 text-muted-foreground" />
              </div>
              <Textarea
                value={editedMessage}
                onChange={(e) => setEditedMessage(e.target.value)}
                className="min-h-[120px]"
                placeholder="Digite sua mensagem..."
              />
              <p className="text-xs text-muted-foreground mt-1">
                Use {'{nome}'}, {'{empresa}'}, {'{endereco}'} para personalizar
              </p>
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowContinueDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={executeContinueCampaign} disabled={isSending}>
              {continueMode === 'continue' ? (
                <>
                  <Play className="w-4 h-4 mr-2" />
                  Continuar Envio
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  Enviar Remarketing
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default WhatsAppModule;
