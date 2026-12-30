// The mathematical study of the game. A separate page on purpose: the game neither links to it nor ships its code.
import './style.css';
import { analysis } from './ui/analysis';

void analysis(document.querySelector<HTMLElement>('#app')!, () => (location.href = import.meta.env.BASE_URL));
