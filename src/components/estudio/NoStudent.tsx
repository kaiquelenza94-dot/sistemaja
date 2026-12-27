/** Dono ou professor abrindo a área do aluno: não têm cadastro de aluno. */
export default function NoStudent({ gym }: { gym?: boolean }) {
  return <p className="card text-center text-sm text-slate-500">Você está com uma conta da equipe. {gym ? "Esta tela é a que o cliente vê com a conta dele. Para experimentar, saia e crie uma conta de cliente." : "Esta tela é a que o aluno vê com a conta dele."}</p>;
}
