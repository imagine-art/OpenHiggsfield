// Route existing support links to the relevant local lesson or account guide.
export function accessRoute(original:string):string|undefined {
  if (/^@[^/]+(?:\/projects\/[^/]+)?$/.test(original)) return 'community/creators/'+original;
  const aliases:Record<string,string> = {
    'grants':'contests/grants',
    'earn':'contests/earn',
    'trust':'team/trust',
    'account':'team/account',
    'roblox-studio-intro':'plugins/roblox',
    'connectors/slack':'plugins/slack',
    'mcp/bundles/production-skills':'image-to-3d',
    '3d':'image-to-3d',
    'cli':'mcp/cli',
    'api':'mcp/api',
    'the studio-api':'mcp/api',
    'the%20studio-api':'mcp/api',
    'the-studio-api':'mcp/api',
    'skills':'agent/skills',
    'url-to-video':'studios/marketing/link',
    'ad-multiplier':'studios/marketing/variants',
    'marketing-automation':'studios/marketing/brand',
    'ads':'studios/marketing/brand',
    'creator-hub':'learn/help',
    'contact':'learn/help/support',
    'support':'learn/help/support',
    'changelog':'learn/changes',
    'team-plan':'pricing/team',
    'enterprise':'learn/help/manage-account/directory',
    'start/agent':'agent',
    'supercomputer-intro':'learn/help/tools/agent',
    'supercomputer/marketplace/apps':'playable/apps',
    'supercomputer/marketplace/skills':'agent/skills',
    'supercomputer/marketplace/games':'playable/games',
    'cookie-notice':'learn/help/account/cookies',
    'privacy-policy':'learn/help/account/privacy',
    'terms-of-use-agreement':'learn/help/account/rights',
    'affiliate/terms-of-use-agreement':'learn/help/business/partnerships',
    'affiliate-terms-of-use-agreement':'learn/help/business/partnerships',
  };
  if (Object.hasOwn(aliases,original)) return aliases[original];
  for (const start of ['creator-hub/help-center','enterprise-help-center']) {
    if (original===start || original.startsWith(start+'/')) return 'learn/help'+original.slice(start.length);
  }
}
