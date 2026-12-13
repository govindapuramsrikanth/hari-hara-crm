import { chatGPTSignInPath, getChatGPTUser } from "./chatgpt-auth";
import { Crm, Brand } from "./workspace";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getChatGPTUser();
  if (!user) return (
    <main className="sign-in">
      <section className="panel">
        <Brand />
        <h1>Sales workspace</h1>
        <p>Sign in with ChatGPT to open the private Hari Hara Machinery CRM.</p>
        <a className="button primary" href={chatGPTSignInPath("/")} target="_top">Sign in with ChatGPT</a>
      </section>
    </main>
  );
  return <Crm />;
}
