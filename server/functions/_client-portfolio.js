'use strict';

const keys = ['client_portfolio_projects', 'client_portfolio_overrides', 'client_portfolio_hidden'];

async function loadPortfolio(db, user) {
  const { data, error } = await db.from('client_portfolios').select('data,revision').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  const legacy = Object.fromEntries(keys.filter(key => user.user_metadata?.[key] != null)
    .map(key => [key, user.user_metadata[key]]));
  return data || { data: legacy, revision: 0 };
}

module.exports = { keys, loadPortfolio };
