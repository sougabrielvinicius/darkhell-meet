// netlify/functions/turn.mts
// Gera credenciais temporárias de TURN na Cloudflare.
// A chave secreta fica só aqui no servidor (variáveis de ambiente do Netlify).

const TTL_SECONDS = 12 * 60 * 60; // credenciais valem 12 horas

interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

// Porta 53 é bloqueada pelos navegadores e só atrasaria a conexão
function withoutPort53(server: IceServer): IceServer | null {
  const list = Array.isArray(server.urls) ? server.urls : [server.urls];
  const urls = list.filter((u) => !/:53(\?|$)/.test(u));
  if (urls.length === 0) return null;
  return { ...server, urls };
}

export default async (req: Request) => {
  if (req.method !== "GET") {
    return json({ error: "Método não permitido" }, 405);
  }

  // Navegadores informam de onde vem o pedido: só aceita do próprio site
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") {
    return json({ error: "Acesso negado" }, 403);
  }

  const keyId = process.env.CF_TURN_KEY_ID;
  const apiToken = process.env.CF_TURN_API_TOKEN;
  if (!keyId || !apiToken) {
    return json({ error: "TURN não configurado no servidor" }, 500);
  }

  try {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: TTL_SECONDS }),
      },
    );

    if (!res.ok) {
      return json({ error: "A Cloudflare recusou o pedido", status: res.status }, 502);
    }

    const data = (await res.json()) as { iceServers?: IceServer | IceServer[] };
    const raw = Array.isArray(data.iceServers)
      ? data.iceServers
      : data.iceServers
        ? [data.iceServers]
        : [];

    const iceServers = raw
      .map(withoutPort53)
      .filter((s): s is IceServer => s !== null);

    return json({ iceServers, ttl: TTL_SECONDS });
  } catch {
    return json({ error: "Falha ao falar com a Cloudflare" }, 502);
  }
};

export const config = {
  path: "/api/turn",
};