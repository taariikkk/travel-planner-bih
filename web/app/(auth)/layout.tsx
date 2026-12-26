import { AuthScene } from "./auth-scene";

/**
 * Login and register share this layout, so the river (and its video) keeps running while the route changes between
 * them. The scene reads the route and draws the matching form; the pages only make the two addresses exist.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AuthScene />
      {children}
    </>
  );
}
