import Image from "next/image";

type Props = { name: "hero" | "about" | "services" | "process" | "footer"; className?: string };

/**
 * A still taken from the 3D scene. It only appears (and only downloads) when the live scene
 * cannot run: reduced motion, data saver, or no WebGL.
 */
export function Still({ name, className = "" }: Props) {
  return (
    <div aria-hidden className="still pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <Image src={`/posters/${name}.webp`} alt="" fill sizes="100vw" quality={75} className={`object-cover ${className}`} />
      <div className="absolute inset-0 bg-linear-to-r from-ink/70 via-transparent to-transparent" />
    </div>
  );
}
