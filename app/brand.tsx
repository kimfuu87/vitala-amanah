import Link from "next/link";
import { Leaf } from "lucide-react";

export function Brand({ href = "/" }: { href?: string }) {
  return <Link href={href} className="amanah-brand" aria-label="Vitala Amanah home">
    <span className="amanah-mark" aria-hidden="true"><Leaf size={20} strokeWidth={1.75} /></span>
    <span className="amanah-wordmark">Vitala <b>Amanah</b></span>
  </Link>;
}
