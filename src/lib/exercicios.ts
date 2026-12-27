/** Guia "como fazer" de cada exercício: o boneco em public/exercicios/{id}.mp4, onde pega e o passo a passo narrado em {id}.mp3. */
import tempos from "./exercicios-tempos.json";

export type Guide = {
  id: string; name: string; muscle: string;
  /** Onde pega: em vermelho no boneco. */ hit: string;
  /** Quem ajuda: em laranja no boneco. */ also: string;
  steps: string[]; errors: string[]; breath: string;
};
const g = (id: string, name: string, muscle: string, hit: string, also: string, steps: string[], errors: string[], breath: string): Guide => ({ id, name, muscle, hit, also, steps, errors, breath });

export const GUIDES: Guide[] = [
  g("supino-reto", "Supino reto", "Peito", "Peito", "Tríceps e frente dos ombros",
    ["Deite no banco com os pés firmes no chão e os olhos embaixo da barra.", "Segure a barra um pouco mais aberta que os ombros e junte as escápulas, com o peito para cima.", "Desça a barra devagar até perto do meio do peito.", "Empurre para cima até quase esticar os braços."],
    ["Quicar a barra no peito", "Abrir demais os cotovelos, na linha dos ombros", "Tirar o quadril do banco"], "Puxe o ar na descida e solte ao empurrar."),
  g("supino-inclinado", "Supino inclinado", "Peito", "Parte de cima do peito", "Frente dos ombros e tríceps",
    ["Deixe o banco inclinado, por volta de 30 graus, e sente com os pés firmes.", "Comece com os halteres ao lado do peito e os punhos retos.", "Empurre para cima, aproximando os halteres sem bater um no outro.", "Desça devagar até sentir o peito alongar."],
    ["Deixar o banco quase em pé, que joga tudo no ombro", "Descer rápido", "Arquear demais as costas"], "Puxe o ar na descida e solte ao empurrar."),
  g("crucifixo", "Crucifixo", "Peito", "Peito", "Frente dos ombros",
    ["Deite com os halteres acima do peito, uma palma olhando para a outra.", "Deixe os cotovelos um pouco dobrados e mantenha assim até o fim.", "Abra os braços devagar, até a altura do peito.", "Feche como se fosse dar um abraço."],
    ["Esticar totalmente os cotovelos", "Usar carga pesada demais", "Descer os braços abaixo da linha do banco"], "Puxe o ar ao abrir e solte ao fechar."),
  g("flexao", "Flexão de braço", "Peito", "Peito", "Tríceps, ombros e abdômen",
    ["Apoie as mãos no chão, um pouco mais abertas que os ombros.", "Deixe o corpo reto da cabeça ao calcanhar, com a barriga firme.", "Desça até o peito chegar perto do chão.", "Empurre o chão e volte. Se ficar difícil, apoie os joelhos."],
    ["Deixar o quadril cair", "Levantar o bumbum", "Descer só a cabeça"], "Puxe o ar na descida e solte ao subir."),
  g("puxada-frontal", "Puxada frontal", "Costas", "Costas", "Bíceps e parte de trás dos ombros",
    ["Sente com as coxas presas no apoio e segure a barra mais aberta que os ombros.", "Abra o peito e incline o corpo só um pouco para trás.", "Puxe a barra até a parte de cima do peito, levando os cotovelos para baixo.", "Volte devagar até esticar os braços."],
    ["Puxar a barra por trás da nuca", "Balançar o corpo para dar impulso", "Soltar o peso na volta"], "Solte o ar ao puxar e puxe o ar na volta."),
  g("remada-curvada", "Remada curvada", "Costas", "Meio das costas", "Bíceps, trapézio e lombar",
    ["Segure a barra e incline o tronco para frente, com os joelhos um pouco dobrados.", "Deixe as costas retas e a barriga firme.", "Puxe a barra até a barriga, com os cotovelos perto do corpo.", "Desça devagar até esticar os braços."],
    ["Arredondar as costas", "Subir o tronco para dar impulso", "Puxar só com os braços"], "Solte o ar ao puxar e puxe o ar na descida."),
  g("remada-baixa", "Remada baixa", "Costas", "Meio das costas", "Bíceps e trapézio",
    ["Sente com os pés no apoio e os joelhos um pouco dobrados.", "Segure o puxador com os braços esticados e as costas retas.", "Puxe até a barriga e aperte as escápulas uma contra a outra.", "Volte devagar, sem deixar o corpo ir junto."],
    ["Jogar o tronco para trás", "Encolher os ombros", "Voltar rápido demais"], "Solte o ar ao puxar e puxe o ar na volta."),
  g("remada-unilateral", "Remada unilateral", "Costas", "Costas, um lado de cada vez", "Bíceps e parte de trás dos ombros",
    ["Apoie um joelho e uma mão no banco. O outro pé fica firme no chão.", "Deixe as costas retas e o braço com o halter esticado para baixo.", "Puxe o halter até a cintura, com o cotovelo perto do corpo.", "Desça devagar. Termine um lado e troque."],
    ["Girar o tronco para subir o peso", "Puxar em direção ao ombro", "Arredondar as costas"], "Solte o ar ao puxar e puxe o ar na descida."),
  g("desenvolvimento", "Desenvolvimento", "Ombros", "Ombros", "Tríceps e trapézio",
    ["Sente com as costas apoiadas e os halteres na altura das orelhas.", "Deixe os punhos retos e a barriga firme.", "Empurre para cima até quase esticar os braços.", "Desça devagar até a altura das orelhas."],
    ["Arquear as costas para subir o peso", "Bater os halteres em cima", "Descer só até a metade"], "Solte o ar ao empurrar e puxe o ar na descida."),
  g("elevacao-lateral", "Elevação lateral", "Ombros", "Lateral dos ombros", "Trapézio",
    ["Fique em pé com os halteres ao lado do corpo.", "Dobre só um pouco os cotovelos.", "Suba os braços para os lados até a altura dos ombros.", "Desça devagar, segurando o peso."],
    ["Balançar o corpo", "Subir acima da linha dos ombros", "Encolher os ombros"], "Solte o ar ao subir e puxe o ar na descida."),
  g("crucifixo-inverso", "Crucifixo inverso", "Ombros", "Parte de trás dos ombros", "Trapézio e meio das costas",
    ["Incline o tronco para frente, com as costas retas e os joelhos um pouco dobrados.", "Deixe os halteres embaixo do peito, com os cotovelos levemente dobrados.", "Abra os braços para os lados até a altura dos ombros.", "Volte devagar, sem soltar o peso."],
    ["Usar carga pesada demais", "Levantar o tronco junto", "Arredondar as costas"], "Solte o ar ao abrir e puxe o ar na volta."),
  g("rosca-direta", "Rosca direta", "Bíceps", "Bíceps", "Antebraço",
    ["Fique em pé e segure a barra com as palmas para cima, na largura dos ombros.", "Cole os cotovelos ao lado do corpo.", "Suba a barra até perto do peito, mexendo só o antebraço.", "Desça devagar até esticar os braços."],
    ["Balançar o corpo para subir", "Levar os cotovelos para frente", "Soltar o peso na descida"], "Solte o ar ao subir e puxe o ar na descida."),
  g("rosca-martelo", "Rosca martelo", "Bíceps", "Bíceps e antebraço", "Lateral do braço",
    ["Fique em pé com os halteres ao lado do corpo, uma palma olhando para a outra.", "Cole os cotovelos ao lado do corpo.", "Suba os halteres sem girar os punhos, como quem segura um martelo.", "Desça devagar até esticar os braços."],
    ["Girar os punhos na subida", "Balançar o corpo", "Tirar os cotovelos do lugar"], "Solte o ar ao subir e puxe o ar na descida."),
  g("triceps-corda", "Tríceps corda", "Tríceps", "Tríceps, atrás do braço", "Antebraço",
    ["Fique de frente para a polia e segure a corda na altura do peito.", "Cole os cotovelos ao lado do corpo.", "Empurre para baixo até esticar os braços e abra a corda no final.", "Volte devagar até a altura do peito."],
    ["Abrir os cotovelos", "Jogar o peso do corpo em cima da corda", "Voltar rápido demais"], "Solte o ar ao empurrar e puxe o ar na volta."),
  g("triceps-testa", "Tríceps testa", "Tríceps", "Tríceps, atrás do braço", "Antebraço",
    ["Deite no banco com a barra acima do peito e os braços esticados.", "Deixe os cotovelos apontados para cima, sem abrir.", "Dobre só os cotovelos e desça a barra até perto da testa.", "Estique os braços de volta."],
    ["Abrir os cotovelos", "Mexer os ombros junto", "Usar carga pesada demais"], "Puxe o ar na descida e solte ao esticar."),
  g("agachamento", "Agachamento livre", "Pernas", "Frente da coxa e glúteos", "Parte de trás da coxa e lombar",
    ["Apoie a barra na parte de cima das costas, nunca no pescoço.", "Afaste os pés na largura dos ombros, com as pontas um pouco para fora.", "Desça como se fosse sentar em uma cadeira, com o peito aberto.", "Empurre o chão com o pé inteiro e suba."],
    ["Deixar os joelhos caírem para dentro", "Tirar o calcanhar do chão", "Arredondar as costas"], "Puxe o ar antes de descer e solte ao subir."),
  g("leg-press", "Leg press", "Pernas", "Frente da coxa e glúteos", "Parte de trás da coxa",
    ["Encoste bem as costas e o quadril no banco.", "Coloque os pés no meio da plataforma, na largura dos ombros.", "Desça até os joelhos formarem mais ou menos 90 graus.", "Empurre com o pé inteiro, sem travar os joelhos no final."],
    ["Tirar o quadril do banco na descida", "Travar os joelhos em cima", "Juntar os joelhos"], "Puxe o ar na descida e solte ao empurrar."),
  g("cadeira-extensora", "Cadeira extensora", "Pernas", "Frente da coxa", "Só ela trabalha aqui",
    ["Ajuste o banco para o joelho ficar na linha do eixo da máquina.", "Deixe o rolo logo acima dos pés e segure nos apoios.", "Estique as pernas até em cima e aperte a coxa por um segundo.", "Desça devagar, sem deixar o peso bater."],
    ["Dar tranco para subir", "Levantar o quadril do banco", "Soltar o peso na descida"], "Solte o ar ao esticar e puxe o ar na descida."),
  g("afundo", "Afundo", "Glúteos", "Glúteos e frente da coxa", "Parte de trás da coxa",
    ["Segure os halteres e dê um passo grande para frente.", "Deixe o tronco reto e a barriga firme.", "Desça até o joelho de trás chegar perto do chão.", "Suba empurrando com o pé da frente. Termine um lado e troque."],
    ["Deixar o joelho da frente cair para dentro", "Dar um passo curto demais", "Inclinar o tronco para frente"], "Puxe o ar na descida e solte ao subir."),
  g("stiff", "Stiff", "Posterior", "Parte de trás da coxa e glúteos", "Lombar",
    ["Fique em pé com a barra na frente das coxas e os joelhos só um pouco dobrados.", "Jogue o quadril para trás e desça a barra rente às pernas.", "Vá até sentir a parte de trás da coxa alongar, com as costas retas.", "Suba levando o quadril para frente."],
    ["Arredondar as costas", "Dobrar demais os joelhos", "Afastar a barra do corpo"], "Puxe o ar na descida e solte ao subir."),
  g("mesa-flexora", "Mesa flexora", "Posterior", "Parte de trás da coxa", "Panturrilha",
    ["Deite de barriga para baixo, com os joelhos logo depois do fim do banco.", "Deixe o rolo acima do calcanhar e segure nos apoios.", "Dobre os joelhos e traga o rolo em direção ao bumbum.", "Desça devagar até quase esticar as pernas."],
    ["Levantar o quadril do banco", "Dar tranco para subir", "Soltar o peso na descida"], "Solte o ar ao dobrar e puxe o ar na descida."),
  g("elevacao-pelvica", "Elevação pélvica", "Glúteos", "Glúteos", "Parte de trás da coxa",
    ["Apoie a parte de cima das costas no banco e a barra em cima do quadril.", "Deixe os pés firmes, na largura do quadril.", "Suba o quadril até o corpo ficar reto e aperte os glúteos por um segundo.", "Desça devagar, sem sentar no chão."],
    ["Arquear a lombar em cima", "Empurrar com a ponta dos pés", "Subir só até a metade"], "Solte o ar ao subir e puxe o ar na descida."),
  g("panturrilha", "Panturrilha em pé", "Panturrilha", "Panturrilha", "Só ela trabalha aqui",
    ["Apoie a ponta dos pés no degrau e segure na barra para ter equilíbrio.", "Desça o calcanhar até sentir alongar.", "Suba na ponta dos pés o máximo que conseguir.", "Segure um segundo em cima e desça devagar."],
    ["Fazer rápido, quicando", "Dobrar os joelhos", "Subir só até a metade"], "Solte o ar ao subir e puxe o ar na descida."),
  g("prancha", "Prancha", "Abdômen", "Abdômen", "Ombros e lombar",
    ["Apoie os antebraços no chão, com os cotovelos embaixo dos ombros.", "Estique as pernas e apoie a ponta dos pés.", "Deixe o corpo reto e aperte a barriga e os glúteos.", "Segure a posição até acabar o tempo."],
    ["Deixar o quadril cair", "Levantar o bumbum", "Prender a respiração"], "Respire devagar o tempo todo, sem prender o ar."),
  g("abdominal-supra", "Abdominal supra", "Abdômen", "Parte de cima do abdômen", "Só ele trabalha aqui",
    ["Deite com os joelhos dobrados e os pés no chão.", "Deixe as mãos atrás da cabeça, sem puxar o pescoço.", "Suba os ombros do chão apertando a barriga.", "Desça devagar, sem relaxar a barriga."],
    ["Puxar o pescoço com as mãos", "Subir com impulso", "Tirar os pés do chão"], "Solte o ar ao subir e puxe o ar na descida."),
  g("abdominal-infra", "Abdominal infra", "Abdômen", "Parte de baixo do abdômen", "Frente do quadril",
    ["Deite de costas, com as mãos no chão ao lado do corpo.", "Junte as pernas e deixe os pés um pouco acima do chão.", "Suba as pernas até elas apontarem para o teto.", "Desça devagar, sem encostar os pés no chão."],
    ["Tirar a lombar do chão na descida", "Soltar as pernas de uma vez", "Dar impulso com o quadril"], "Solte o ar ao subir e puxe o ar na descida."),
  g("esteira", "Esteira", "Cardio", "Pernas e coração", "Panturrilha e abdômen",
    ["Comece caminhando por dois minutos para aquecer.", "Aumente até um ritmo em que você ainda consiga falar frases curtas.", "Deixe o corpo reto, olhe para frente e solte os braços.", "Nos dois últimos minutos, volte a caminhar."],
    ["Segurar no apoio o tempo todo", "Olhar para os pés", "Começar rápido demais"], "Respire no ritmo dos passos, sem prender o ar."),
  g("polichinelo", "Polichinelo", "Cardio", "Panturrilha e ombros", "Pernas e coração",
    ["Fique em pé, com os pés juntos e os braços ao lado do corpo.", "Salte abrindo as pernas e subindo os braços ao mesmo tempo.", "Salte de novo e volte à posição do começo.", "Caia na ponta dos pés, com os joelhos macios."],
    ["Cair com o pé inteiro e os joelhos travados", "Subir os braços só até a metade", "Perder o ritmo no meio"], "Respire no ritmo dos saltos."),
  g("escalador", "Escalador", "Cardio", "Abdômen", "Ombros e frente da coxa",
    ["Fique na posição de flexão, com as mãos embaixo dos ombros.", "Deixe o corpo reto e a barriga firme.", "Traga um joelho em direção ao peito.", "Troque as pernas, como se estivesse correndo no chão."],
    ["Levantar o bumbum", "Tirar as mãos da linha dos ombros", "Correr sem controlar a barriga"], "Respire curto e no ritmo, sem prender o ar."),
];

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const SAME: Record<string, string> = { "supino inclinado com halteres": "supino-inclinado", agachamento: "agachamento", "panturrilha": "panturrilha", "desenvolvimento com halteres": "desenvolvimento" };
const BY_NAME = new Map(GUIDES.map((x) => [plain(x.name), x] as const)), BY_ID = new Map(GUIDES.map((x) => [x.id, x] as const));
export const guide = (id: string) => BY_ID.get(id)!;
/** Guia pelo nome escrito na ficha (null para exercício digitado à mão). */
export const guideOf = (name: string): Guide | null => BY_NAME.get(plain(name)) ?? BY_ID.get(SAME[plain(name)] ?? "") ?? null;

/** Narração: onde pega, cada passo e a respiração. Os tempos (em segundos) dizem quando cada parte começa. */
export const narration = (x: Guide) => [`${x.name}. Onde pega: ${x.hit.toLowerCase()}.`, ...x.steps, x.breath];
export const startsOf = (id: string): number[] => (tempos as Record<string, number[]>)[id] ?? [];
