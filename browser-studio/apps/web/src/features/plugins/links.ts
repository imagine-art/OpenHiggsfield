import type { PluginID } from '../../kit/plugin-links.ts';
import { to } from '../../kit/router.ts';

export const transferPath = (id: PluginID) => 'plugins/' + id + '/transfer';
export const transferLink = (id: PluginID, use?: string) => to(transferPath(id), { use });
export const designLink = (id: PluginID, use?: string) => to('plugins/' + id + '/design', { use });
