import type { ReactNode } from "react";
import { Text } from "@/design/ui";
import p from "./playground.module.css";

export function Group({ id, index, title, children }: { id: string; index: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className={p.group}>
      <div className={p.groupHead}>
        <span className={p.groupIndex}>{index}</span>
        <Text as="h2" size="h2">{title}</Text>
      </div>
      {children}
    </section>
  );
}

export function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={p.specimen}>
      <span className={p.label}>{name}</span>
      {children}
    </div>
  );
}
