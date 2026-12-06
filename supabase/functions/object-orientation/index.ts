const corsHeadersBase = {
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin',
};

function allowedOrigins(): string[] {
  const configured = Deno.env.get('APP_ORIGINS');
  return (configured || 'http://localhost:4200,http://127.0.0.1:4200')
    .split(',').map((item) => item.trim()).filter(Boolean);
}

function response(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeadersBase,
      'Access-Control-Allow-Origin': origin || '*',
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function publicApiKey(): string | null {
  const legacy = Deno.env.get('SUPABASE_ANON_KEY');
  if (legacy) return legacy;
  const single = Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  if (single) return single;
  const named = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  if (!named) return null;
  try {
    const keys = JSON.parse(named) as Record<string, unknown>;
    const defaultKey = keys['default'];
    if (typeof defaultKey === 'string') return defaultKey;
    if (defaultKey && typeof defaultKey === 'object' && 'api_key' in defaultKey) return String((defaultKey as { api_key: unknown }).api_key);
    const first = Object.values(keys)[0];
    if (typeof first === 'string') return first;
  } catch { /* no incluir valores de claves en respuestas/logs */ }
  return null;
}

function postgrestMessage(payload: unknown): string {
  if (payload && typeof payload === 'object' && 'message' in payload) return String((payload as { message: unknown }).message);
  return 'Supabase no pudo completar la solicitud.';
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, 5) : [];
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return response({}, 200, origin);
  if (req.method !== 'POST') return response({ error: 'Usa POST para solicitar una orientacion.' }, 405, origin);
  if (origin && !allowedOrigins().includes(origin)) return response({ error: 'Este origen no esta autorizado.' }, 403, origin);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const apiKey = publicApiKey();
  const openAiKey = Deno.env.get('OPENAI_API_KEY');
  const authorization = req.headers.get('Authorization');
  if (!supabaseUrl || !apiKey || !openAiKey) {
    return response({ error: 'La funcion de orientacion no esta configurada. Revisa sus secretos en Supabase.' }, 503, origin);
  }
  if (!authorization?.startsWith('Bearer ')) return response({ error: 'Inicia sesion para analizar tu objeto.' }, 401, origin);

  let objectId: string;
  try {
    const body = await req.json();
    objectId = typeof body?.object_id === 'string' ? body.object_id : '';
  } catch {
    return response({ error: 'La solicitud no contiene un object_id valido.' }, 400, origin);
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(objectId)) {
    return response({ error: 'Selecciona un objeto valido.' }, 400, origin);
  }

  const baseUrl = supabaseUrl.replace(/\/$/, '');
  const headers = { apikey: apiKey, Authorization: authorization, Accept: 'application/json' };
  try {
    const authResponse = await fetch(`${baseUrl}/auth/v1/user`, { headers, signal: AbortSignal.timeout(15000) });
    if (!authResponse.ok) return response({ error: 'La sesion ya no es valida. Inicia sesion de nuevo.' }, 401, origin);
    const authUser = await authResponse.json();
    if (typeof authUser?.id !== 'string') return response({ error: 'No se pudo validar la cuenta.' }, 401, origin);

    const objectUrl = new URL(`${baseUrl}/rest/v1/objects`);
    objectUrl.searchParams.set('select', 'id,owner_id,name,category,description,condition,image_url');
    objectUrl.searchParams.set('id', `eq.${objectId}`);
    objectUrl.searchParams.set('owner_id', `eq.${authUser.id}`);
    objectUrl.searchParams.set('limit', '1');
    const objectResponse = await fetch(objectUrl, { headers, signal: AbortSignal.timeout(15000) });
    if (!objectResponse.ok) return response({ error: `No se pudo leer tu objeto: ${postgrestMessage(await objectResponse.json().catch(() => null))}` }, 400, origin);
    const objects = await objectResponse.json();
    const item = Array.isArray(objects) ? objects[0] : null;
    if (!item) return response({ error: 'No encontramos ese objeto en tu cuenta.' }, 404, origin);
    if (typeof item.image_url !== 'string' || !item.image_url) return response({ error: 'Agrega una foto antes de solicitar el analisis visual.' }, 400, origin);

    const imageUrl = new URL(item.image_url);
    const projectUrl = new URL(baseUrl);
    if (imageUrl.origin !== projectUrl.origin || !imageUrl.pathname.startsWith('/storage/v1/object/public/ciclo-util-images/')) {
      return response({ error: 'La foto no pertenece al almacenamiento de Ciclo Util.' }, 400, origin);
    }

    const quotaResponse = await fetch(`${baseUrl}/rest/v1/rpc/reserve_object_ai_orientation`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_object_id: objectId }), signal: AbortSignal.timeout(15000),
    });
    if (!quotaResponse.ok) {
      const quotaError = postgrestMessage(await quotaResponse.json().catch(() => null));
      return response({ error: quotaError }, quotaError.toLowerCase().includes('limite') ? 429 : 403, origin);
    }

    const prompt = `Analiza la fotografia y los datos del objeto solo para orientar su reparacion o reutilizacion. Responde SIEMPRE en espanol y como JSON valido con exactamente estos campos: summary (string), possible_causes (array de strings), safe_steps (array de strings), repair_or_reuse (string), confidence ("baja" o "moderada"), disclaimer (string). Indica posibilidades, nunca una causa confirmada. No inventes danos que no se vean ni afirmes que puedes inspeccionar componentes internos. No des instrucciones para abrir aparatos conectados a la corriente ni manipular baterias. Si hay calor, humo, chispas, olor a quemado, bateria hinchada, cables pelados o riesgo electrico, indica dejar de usarlo, desconectarlo solo si es seguro y contactar un tecnico. No indiques precios ni garantices que reparar sea seguro. Si foto y descripcion no bastan, dilo claramente y recomienda evaluacion presencial. Datos: nombre=${String(item.name).slice(0, 80)}, categoria=${String(item.category).slice(0, 80)}, condicion=${String(item.condition).slice(0, 80)}, descripcion=${String(item.description).slice(0, 1000)}.`;
    const aiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${openAiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('OPENAI_VISION_MODEL') || 'gpt-4.1-mini',
        max_completion_tokens: 700,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Eres un orientador prudente sobre reparacion y reutilizacion de objetos. Tu salida es informativa, no un diagnostico tecnico certificado. Sigue el esquema JSON solicitado.' },
          { role: 'user', content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: item.image_url, detail: 'low' } },
          ] },
        ],
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!aiResponse.ok) {
      const providerError = await aiResponse.json().catch(() => null);
      const providerMessage = providerError?.error?.message;
      console.error('AI provider request failed:', aiResponse.status, typeof providerMessage === 'string' ? providerMessage : 'No provider message');
      return response({ error: aiResponse.status === 429 ? 'El proveedor de IA esta temporalmente limitado. Intenta mas tarde.' : 'El analisis de IA no pudo completarse. Revisa la clave y el saldo API del proveedor.' }, 502, origin);
    }

    const completion = await aiResponse.json();
    const raw = completion?.choices?.[0]?.message?.content;
    let result: Record<string, unknown>;
    try { result = JSON.parse(typeof raw === 'string' ? raw : ''); }
    catch { return response({ error: 'La IA devolvio una respuesta que no se pudo interpretar. Intenta otra vez.' }, 502, origin); }

    const resultBody = {
      summary: typeof result['summary'] === 'string' ? result['summary'].slice(0, 1000) : 'No fue posible resumir el objeto.',
      possible_causes: stringList(result['possible_causes']),
      safe_steps: stringList(result['safe_steps']),
      repair_or_reuse: typeof result['repair_or_reuse'] === 'string' ? result['repair_or_reuse'].slice(0, 1000) : 'Solicita una revision presencial.',
      confidence: result['confidence'] === 'moderada' ? 'moderada' : 'baja',
      disclaimer: typeof result['disclaimer'] === 'string' ? result['disclaimer'].slice(0, 500) : 'La orientacion puede equivocarse y no sustituye la revision de un tecnico.',
    };
    return response(resultBody, 200, origin);
  } catch (error) {
    console.error('Object orientation failed:', error instanceof Error ? error.message : 'Unexpected failure');
    return response({ error: 'No se pudo conectar con el servicio de orientacion. Intenta otra vez en un momento.' }, 502, origin);
  }
});
