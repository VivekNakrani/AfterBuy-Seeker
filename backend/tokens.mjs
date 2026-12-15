const mintPattern = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

function tokens(rows) {
  const found = new Map()
  for (const { id, attributes } of rows ?? []) {
    const mint = attributes?.address
    if (!mintPattern.test(mint) || id !== 'solana_' + mint) continue
    const { name, symbol, image_url } = attributes
    found.set(mint, { mint, name, symbol, image: image_url })
  }
  return [...found.values()]
}

export async function searchTokens(request, query) {
  if (mintPattern.test(query)) {
    const result = await request('/onchain/networks/solana/tokens/' + query)
    return tokens([result.data].filter(Boolean)).filter((token) => token.mint === query)
  }
  const key = query.toLowerCase()
  const result = await request('/onchain/search/pools', {
    network: 'solana',
    query,
    include: 'base_token,quote_token',
  })
  const matches = tokens(result.included).filter((token) =>
    [token.name, token.symbol].some((text) => text?.toLowerCase().includes(key)),
  )
  const exact = (token) => Number(token.symbol?.toLowerCase() === key)
  return matches.sort((a, b) => exact(b) - exact(a))
}
