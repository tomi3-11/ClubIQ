export type PublicLink = { label: string; href: string };

export function publicLinks(): PublicLink[] {
  return [
    { label: "Home", href: "/" },
    { label: "Programs", href: "/programs" },
    { label: "Roadmaps", href: "/roadmaps" },
    { label: "Sessions", href: "/sessions" },
    { label: "Resources", href: "/resources" },
    { label: "Community", href: "/community" },
    { label: "Partners", href: "/partners" },
  ];
}
