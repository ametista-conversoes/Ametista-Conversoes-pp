/** `fetch()` que rejeita com uma mensagem legível em vez do "Failed to
 * fetch"/"Load failed" cru do navegador — acontece sobretudo no celular,
 * quando a tela bloqueia ou o app perde foco no meio de uma requisição
 * demorada (chat da Cassie, Comunicação Persuasiva, conectar/desconectar
 * integrações) e o navegador cancela a conexão sozinho. Não corrige a
 * causa (isso é comportamento do navegador/SO, não bug do app), só evita
 * expor o texto técnico pro usuário. */
export async function fetchFriendly(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init)
  } catch {
    throw new Error('Falha de conexão — confira sua internet e tente de novo. Se a tela bloqueou durante o carregamento, isso também pode ter cortado a conexão.')
  }
}

/** Chamada a uma Edge Function com a sessão do usuário. Se o servidor
 * recusar a sessão (401 — token velho, ex.: a senha da conta demo foi
 * redefinida ao "Recriar dados de demonstração"), renova a sessão e tenta
 * de novo uma vez; se nem assim, sai da conta e pede novo login, em vez de
 * mostrar "Sessão inválida" sem saída. */
export async function fetchWithSession(input: string, init: RequestInit = {}): Promise<Response> {
  const { supabase } = await import('@/lib/supabase')
  const call = async (token: string | undefined) =>
    fetchFriendly(input, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token ?? ''}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
    })
  const { data } = await supabase.auth.getSession()
  const res = await call(data.session?.access_token)
  if (res.status !== 401) return res
  const { data: refreshed, error } = await supabase.auth.refreshSession()
  if (!error && refreshed.session) {
    const retry = await call(refreshed.session.access_token)
    if (retry.status !== 401) return retry
  }
  await supabase.auth.signOut()
  throw new Error('Sua sessão expirou. Entre de novo para continuar.')
}
