import { useCatalog, type Text as CatalogText } from '../useCatalog';
import * as messages from './messages';

export type Text = CatalogText<keyof typeof messages.en>;
export const useText = () => useCatalog(messages);
