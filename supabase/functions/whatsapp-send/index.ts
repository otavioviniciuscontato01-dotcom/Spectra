import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CampaignSettings {
  interval: number;
  batchSize: number;
  batchPause: number;
  randomize: boolean;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const getRandomizedDelay = (baseDelay: number, randomize: boolean): number => {
  if (!randomize) return baseDelay;
  const variance = baseDelay * 0.3; // ±30% variation
  return baseDelay + (Math.random() * variance * 2 - variance);
};

const formatPhoneNumber = (number: string): string => {
  // Remove todos os caracteres não numéricos
  let cleaned = number.replace(/\D/g, '');
  
  // Se não começar com código do país, adicionar 55 (Brasil)
  if (!cleaned.startsWith('55')) {
    cleaned = '55' + cleaned;
  }
  
  return cleaned;
};

interface Recipient {
  phone: string;
  name?: string;
  company?: string;
  address?: string;
}

const personalizeMessage = (template: string, recipient: Recipient): string => {
  let msg = template;
  msg = msg.replace(/{nome}/gi, recipient.name || '');
  msg = msg.replace(/{empresa}/gi, recipient.company || '');
  msg = msg.replace(/{endereco}/gi, recipient.address || '');
  return msg.trim();
};

const BAILEYS_SERVER_URL = Deno.env.get('BAILEYS_SERVER_URL');

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { recipients, message, settings, sessionId = 'default' } = await req.json() as {
      recipients: Recipient[];
      message: string;
      settings: CampaignSettings;
      sessionId?: string;
    };

    console.log(`[WhatsApp Send] Starting campaign: ${recipients.length} recipients`);
    
    let sent = 0;
    let failed = 0;

    // Verificar se há servidor Baileys configurado
    const useBaileysServer = !!BAILEYS_SERVER_URL;
    console.log(`[WhatsApp Send] Using ${useBaileysServer ? 'Baileys server' : 'demo mode'}`);

    // Process in batches
    for (let i = 0; i < recipients.length; i += settings.batchSize) {
      const batch = recipients.slice(i, i + settings.batchSize);
      console.log(`[WhatsApp Send] Processing batch ${Math.floor(i / settings.batchSize) + 1}`);

      // Send messages in batch
      for (const recipient of batch) {
        try {
          const formattedNumber = formatPhoneNumber(recipient.phone);
          const personalizedMessage = personalizeMessage(message, recipient);
          console.log(`[WhatsApp Send] Sending to ${formattedNumber} (${recipient.name || 'N/A'})`);
          
          if (useBaileysServer) {
            // Enviar via servidor Baileys real
            try {
              console.log(`[WhatsApp Send] Calling Baileys server at ${BAILEYS_SERVER_URL}/send`);
              const response = await fetch(`${BAILEYS_SERVER_URL}/send`, {
                method: 'POST',
                headers: { 
                  'Content-Type': 'application/json',
                  'ngrok-skip-browser-warning': 'true'
                },
                body: JSON.stringify({
                  sessionId,
                  to: formattedNumber,
                  message: personalizedMessage,
                }),
              });

              const data = await response.json();
              console.log(`[WhatsApp Send] Baileys response:`, JSON.stringify(data));
              
              if (data.success) {
                sent++;
                console.log(`[WhatsApp Send] Message sent successfully to ${formattedNumber}`);
              } else {
                failed++;
                console.error(`[WhatsApp Send] Failed to send to ${formattedNumber}:`, data.error);
              }
            } catch (error) {
              console.error(`[WhatsApp Send] Error calling Baileys server:`, error);
              failed++;
            }
          } else {
            // Modo demonstração
            console.log(`[WhatsApp Send] [DEMO] Sending to ${formattedNumber}: ${personalizedMessage}`);
            
            // Simular sucesso (95% de taxa de sucesso)
            if (Math.random() < 0.95) {
              sent++;
              console.log(`[WhatsApp Send] [DEMO] Message sent successfully`);
            } else {
              failed++;
              console.log(`[WhatsApp Send] [DEMO] Failed to send`);
            }
          }

          // Wait between messages with optional randomization
          const delay = getRandomizedDelay(settings.interval * 1000, settings.randomize);
          console.log(`[WhatsApp Send] Waiting ${Math.round(delay / 1000)}s before next message`);
          await sleep(delay);
        } catch (error) {
          console.error(`[WhatsApp Send] Error sending to ${recipient.phone}:`, error);
          failed++;
        }
      }

      // Pause between batches (except for the last batch)
      if (i + settings.batchSize < recipients.length) {
        console.log(`[WhatsApp Send] Pausing ${settings.batchPause} minutes between batches`);
        await sleep(settings.batchPause * 60 * 1000);
      }
    }

    const progress = {
      sent,
      failed,
      total: recipients.length
    };

    console.log('[WhatsApp Send] Campaign completed:', progress);

    return new Response(
      JSON.stringify({ 
        success: true, 
        progress,
        demo: !useBaileysServer,
        message: useBaileysServer 
          ? 'Mensagens enviadas via Baileys' 
          : 'Modo demonstração - Configure BAILEYS_SERVER_URL para envios reais'
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('[WhatsApp Send] Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
