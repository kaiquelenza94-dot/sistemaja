import { Tom } from "@/components/Desenhos";
import type { Tutorial } from "@/lib/tutoriais";

const TONS = ["#34d399", "#60a5fa", "#fbbf24", "#f472b6", "#818cf8", "#fb923c", "#e879f9"];
export const Tutoriais = ({ lista }: { lista: Tutorial[] }) => <div className="tuto">{lista.map((t, i) => <details key={t.titulo} open={i === 0}><summary><Tom n={t.icone} c={TONS[i % TONS.length]} />{t.titulo}</summary>
  <ol>{t.passos.map((p) => <li key={p}>{p}</li>)}</ol>{t.dica && <p className="dica">{t.dica}</p>}</details>)}</div>;
