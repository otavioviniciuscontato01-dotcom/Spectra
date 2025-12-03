import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Estado em memória (será substituído por banco de dados em produção)
interface SessionState {
  connected: boolean;
  phoneNumber?: string;
  qr?: string;
  timestamp: number;
}

const sessions = new Map<string, SessionState>();

// URL do servidor Baileys externo (configurar como variável de ambiente)
const BAILEYS_SERVER_URL = Deno.env.get('BAILEYS_SERVER_URL');

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, sessionId = 'default' } = await req.json();
    console.log(`[WhatsApp Session] Action: ${action}, Session: ${sessionId}`);

    switch (action) {
      case 'connect':
        // Se tiver servidor Baileys configurado, usar ele
        if (BAILEYS_SERVER_URL) {
          try {
            const url = `${BAILEYS_SERVER_URL}/connect`;
            console.log(`[WhatsApp Session] Connecting to Baileys server: ${url}`);
            
            const response = await fetch(url, {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'User-Agent': 'Spectra-WhatsApp-Client/1.0',
                'ngrok-skip-browser-warning': 'true',
              },
              body: JSON.stringify({ sessionId }),
            });

            console.log(`[WhatsApp Session] Response status: ${response.status}`);
            
            const contentType = response.headers.get('content-type') || '';
            console.log(`[WhatsApp Session] Content-Type: ${contentType}`);
            
            // Verificar se a resposta é JSON
            if (!contentType.includes('application/json')) {
              const textResponse = await response.text();
              console.error(`[WhatsApp Session] Non-JSON response: ${textResponse.substring(0, 200)}`);
              
              // Se for página do ngrok, informar o usuário
              if (textResponse.includes('ngrok') || textResponse.includes('DOCTYPE')) {
                console.log('[WhatsApp Session] Detected ngrok interstitial page, falling back to demo mode');
                // Fallback para modo demo
              } else {
                throw new Error(`Server returned non-JSON response: ${textResponse.substring(0, 100)}`);
              }
            } else {
              const data = await response.json();
              console.log(`[WhatsApp Session] Baileys response:`, JSON.stringify(data));
              
              if (data.qr) {
                // Convert raw QR code string to image URL
                const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(data.qr)}`;
                
                sessions.set(sessionId, {
                  connected: false,
                  qr: qrImageUrl,
                  timestamp: Date.now(),
                });

                console.log(`[WhatsApp Session] QR code generated successfully`);
                return new Response(
                  JSON.stringify({ qr: qrImageUrl }),
                  { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                );
              }

              if (data.connected) {
                sessions.set(sessionId, {
                  connected: true,
                  phoneNumber: data.phoneNumber,
                  timestamp: Date.now(),
                });

                return new Response(
                  JSON.stringify({ 
                    connected: true,
                    phoneNumber: data.phoneNumber 
                  }),
                  { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                );
              }
              
              if (data.error) {
                console.error('[WhatsApp Session] Baileys server error:', data.error);
              }
            }
          } catch (error) {
            console.error('[WhatsApp Session] Error connecting to Baileys server:', error);
          }
        }

        // Modo demonstração - Gerar QR Code simulado
        console.log('[WhatsApp Session] Generating demo QR code');
        const qrData = `BAILEYS_DEMO_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrData)}`;
        
        sessions.set(sessionId, {
          connected: false,
          qr: qrUrl,
          timestamp: Date.now(),
        });

        // Simular conexão após 10 segundos (para demonstração)
        setTimeout(() => {
          const session = sessions.get(sessionId);
          if (session && !session.connected) {
            sessions.set(sessionId, {
              connected: true,
              phoneNumber: '+55 11 99999-9999',
              timestamp: Date.now(),
            });
            console.log('[WhatsApp Session] Demo connection completed');
          }
        }, 10000);

        return new Response(
          JSON.stringify({ 
            qr: qrUrl,
            demo: !BAILEYS_SERVER_URL || true,
            message: BAILEYS_SERVER_URL 
              ? 'Servidor Baileys não respondeu corretamente. Verifique se o ngrok está ativo e acessível.'
              : 'Modo demonstração - Configure BAILEYS_SERVER_URL para usar WhatsApp real'
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );

      case 'status':
        const session = sessions.get(sessionId);
        
        // Se tiver servidor Baileys, verificar status real
        if (BAILEYS_SERVER_URL) {
          try {
            const response = await fetch(`${BAILEYS_SERVER_URL}/status`, {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'User-Agent': 'Spectra-WhatsApp-Client/1.0',
                'ngrok-skip-browser-warning': 'true',
              },
              body: JSON.stringify({ sessionId }),
            });

            const contentType = response.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
              const data = await response.json();
              
              if (data.connected) {
                sessions.set(sessionId, {
                  connected: true,
                  phoneNumber: data.phoneNumber,
                  timestamp: Date.now(),
                });
                
                return new Response(
                  JSON.stringify(data),
                  { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                );
              } else {
                sessions.set(sessionId, {
                  connected: false,
                  timestamp: Date.now(),
                });
              }
            }
          } catch (error) {
            console.error('[WhatsApp Session] Error checking status:', error);
          }
        }

        return new Response(
          JSON.stringify(session || { 
            connected: false,
            demo: !BAILEYS_SERVER_URL 
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );

      case 'disconnect':
        // Se tiver servidor Baileys, desconectar lá também
        if (BAILEYS_SERVER_URL) {
          try {
            await fetch(`${BAILEYS_SERVER_URL}/disconnect`, {
              method: 'POST',
              headers: { 
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'User-Agent': 'Spectra-WhatsApp-Client/1.0',
                'ngrok-skip-browser-warning': 'true',
              },
              body: JSON.stringify({ sessionId }),
            });
          } catch (error) {
            console.error('[WhatsApp Session] Error disconnecting from Baileys server:', error);
          }
        }

        sessions.delete(sessionId);
        
        return new Response(
          JSON.stringify({ success: true }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );

      default:
        return new Response(
          JSON.stringify({ error: 'Invalid action' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
  } catch (error) {
    console.error('[WhatsApp Session] Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
