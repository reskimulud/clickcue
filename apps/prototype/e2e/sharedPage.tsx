import '../../web/src/app/globals.css';
import '../src/share/share.css';
import { createRoot } from 'react-dom/client';
import SharedSong from '../src/share/SharedSong';

createRoot(document.getElementById('root')!).render(<SharedSong />);
