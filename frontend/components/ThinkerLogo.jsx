import Image from "next/image";

export default function ThinkerLogo({ className = "" }) {
  return (
    <Image
      src="/ThinkerLogo.png"
      alt="Thinker AI"
      width={120}
      height={50}
      priority
      style={{ height: "auto" }}
      className={`object-contain ${className}`.trim()}
    />
  );
}
