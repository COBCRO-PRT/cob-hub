import { Logo } from "@/components/Logo";
import { Surface } from "@/components/ui";

/** Link que não vale: serve a todo erro de link, para nunca dizer se um código ou uuid existe. */
export function PedidoInvalid() {
  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center bg-bg px-4 py-8 sm:px-6">
      <Surface light className="relative w-full max-w-[440px] p-6 sm:p-8">
        <Logo className="h-5" />
        <h1 className="type-title mt-6 text-fg">Esse link não vale mais.</h1>
        <p className="type-body mt-2 text-mute">Fale com a Colombo Media e peça um link novo.</p>
      </Surface>
    </main>
  );
}
