import type { ReactNode } from 'react';
import { PrinceOnPlanet } from './Illustrations';

/** Two columns: the illustration with a text on the left, a card with the form on the right. */
export function AuthLayout({ hero, children }: { hero: ReactNode; children: ReactNode }) {
  return (
    <div className="auth">
      <section className="auth-hero">
        <PrinceOnPlanet className="auth-illustration float" />
        {hero}
      </section>
      <section className="card auth-card">{children}</section>
    </div>
  );
}
