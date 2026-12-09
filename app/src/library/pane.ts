import type { ID } from '@verses-and-vinyl/domain';

/** In two panes, what the right pane shows after a delete from the list: the open song stays unless it was the one deleted. */
export function openAfterDelete(openId: ID | null, deletedId: ID): ID | null {
  return openId === deletedId ? null : openId;
}
