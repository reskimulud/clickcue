import '../../web/src/app/globals.css';
import '../src/share/share.css';
import '../src/assistant/assistant.css';
import { createRoot } from 'react-dom/client';
import ConnectedAssistants from '../src/assistant/ConnectedAssistants';
import ConnectPage from '../src/assistant/ConnectPage';
import DraftReview from '../src/assistant/DraftReview';

const pages: Record<string, () => React.ReactNode> = {
  connect: ConnectPage,
  review: DraftReview,
  connections: ConnectedAssistants,
};
const Page = pages[window.location.pathname.split('/').at(-1)!];
createRoot(document.getElementById('root')!).render(<Page />);
