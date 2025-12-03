import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GOOGLE_MAPS_API_KEY = "AIzaSyAuMxxELQ62j3z7928MyqPBmBHj_KPTeGo";

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { query, location, radius = 50000, type, maxResults = 60 } = await req.json();
    
    if (!query && !type) {
      return new Response(
        JSON.stringify({ error: 'Query ou tipo de negócio é obrigatório' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('[Google Maps] Searching:', { query, location, radius, type, maxResults });

    let allResults: any[] = [];
    let nextPageToken: string | null = null;
    let pageCount = 0;
    const maxPages = Math.ceil(maxResults / 20); // Each page returns up to 20 results

    do {
      // Construir a URL de busca do Google Places
      const searchUrl = new URL('https://maps.googleapis.com/maps/api/place/textsearch/json');
      searchUrl.searchParams.append('key', GOOGLE_MAPS_API_KEY);
      
      if (nextPageToken) {
        searchUrl.searchParams.append('pagetoken', nextPageToken);
      } else {
        if (query) {
          searchUrl.searchParams.append('query', query);
        }
        if (location) {
          searchUrl.searchParams.append('location', location);
          searchUrl.searchParams.append('radius', radius.toString());
        }
        if (type) {
          searchUrl.searchParams.append('type', type);
        }
      }

      console.log(`[Google Maps] Fetching page ${pageCount + 1}...`);
      const response = await fetch(searchUrl.toString());
      const data = await response.json();

      if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
        console.error('[Google Maps] API error:', data);
        
        let errorMessage = `Erro da API do Google: ${data.status}`;
        let instructions = '';
        
        if (data.status === 'REQUEST_DENIED') {
          errorMessage = 'API Key do Google Maps não configurada corretamente';
          instructions = 'Verifique se a Places API está habilitada no Google Cloud Console e se o faturamento está ativo.';
        } else if (data.status === 'OVER_QUERY_LIMIT') {
          errorMessage = 'Limite de consultas excedido';
          instructions = 'Aguarde alguns minutos ou aumente o limite no Google Cloud Console.';
        } else if (data.status === 'INVALID_REQUEST') {
          errorMessage = 'Requisição inválida';
          instructions = 'Verifique os parâmetros de busca.';
        }
        
        // If we have some results, return them instead of failing
        if (allResults.length > 0) {
          console.log(`[Google Maps] Returning ${allResults.length} partial results due to error`);
          break;
        }
        
        return new Response(
          JSON.stringify({ 
            error: errorMessage,
            details: instructions,
            status: data.status 
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      allResults = [...allResults, ...(data.results || [])];
      nextPageToken = data.next_page_token || null;
      pageCount++;

      console.log(`[Google Maps] Page ${pageCount}: Found ${data.results?.length || 0} results, total: ${allResults.length}`);

      // If we have enough results, stop
      if (allResults.length >= maxResults) {
        break;
      }

      // Wait before next page request (Google requires a short delay)
      if (nextPageToken) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }

    } while (nextPageToken && pageCount < maxPages);

    // Trim to maxResults
    const trimmedResults = allResults.slice(0, maxResults);

    console.log(`[Google Maps] Getting details for ${trimmedResults.length} places...`);

    // Buscar detalhes para cada lugar (para obter telefone)
    const detailedResults = await Promise.all(
      trimmedResults.map(async (place: any) => {
        try {
          const detailsUrl = new URL('https://maps.googleapis.com/maps/api/place/details/json');
          detailsUrl.searchParams.append('key', GOOGLE_MAPS_API_KEY);
          detailsUrl.searchParams.append('place_id', place.place_id);
          detailsUrl.searchParams.append('fields', 'formatted_phone_number,website,business_status,user_ratings_total');

          const detailsResponse = await fetch(detailsUrl.toString());
          const detailsData = await detailsResponse.json();

          return {
            place_id: place.place_id,
            name: place.name,
            address: place.formatted_address,
            phone: detailsData.result?.formatted_phone_number || null,
            rating: place.rating || null,
            total_reviews: detailsData.result?.user_ratings_total || 0,
            website: detailsData.result?.website || null,
            business_status: detailsData.result?.business_status || 'OPERATIONAL',
            latitude: place.geometry?.location?.lat || null,
            longitude: place.geometry?.location?.lng || null,
            categories: place.types || [],
          };
        } catch (error) {
          console.error('[Google Maps] Error fetching place details:', error);
          return {
            place_id: place.place_id,
            name: place.name,
            address: place.formatted_address,
            phone: null,
            rating: place.rating || null,
            total_reviews: 0,
            website: null,
            business_status: 'OPERATIONAL',
            latitude: place.geometry?.location?.lat || null,
            longitude: place.geometry?.location?.lng || null,
            categories: place.types || [],
          };
        }
      })
    );

    console.log(`[Google Maps] Found ${detailedResults.length} prospects with details`);

    // Salvar automaticamente no banco de dados se o usuário estiver autenticado
    const authHeader = req.headers.get('Authorization');
    if (authHeader) {
      try {
        const supabase = createClient(
          Deno.env.get('SUPABASE_URL') ?? '',
          Deno.env.get('SUPABASE_ANON_KEY') ?? '',
          { global: { headers: { Authorization: authHeader } } }
        );

        // Obter o usuário autenticado
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        
        if (user && !userError) {
          console.log('[Google Maps] Saving prospects to database for user:', user.id);
          
          // Inserir prospects (ignorar duplicados pelo place_id)
          const prospectsToInsert = detailedResults.map(result => ({
            ...result,
            user_id: user.id,
            status: 'novo'
          }));

          const { error: insertError } = await supabase
            .from('prospects')
            .upsert(prospectsToInsert, { 
              onConflict: 'place_id',
              ignoreDuplicates: true 
            });

          if (insertError) {
            console.error('[Google Maps] Error saving prospects:', insertError);
          } else {
            console.log('[Google Maps] Prospects saved successfully');
          }
        }
      } catch (error) {
        console.error('[Google Maps] Error with authenticated save:', error);
      }
    }

    return new Response(
      JSON.stringify({ 
        results: detailedResults,
        count: detailedResults.length 
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );

  } catch (error) {
    console.error('[Google Maps] Error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Erro desconhecido' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
