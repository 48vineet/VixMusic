import Link from "next/link";

const discoveryLinks = [
  { label: "Home", href: "/" },
  { label: "Search", href: "/search" },
  { label: "Explore", href: "/explore" },
  { label: "Charts", href: "/charts" },
  { label: "New Releases", href: "/new-releases" },
  { label: "Moods & Genres", href: "/moods" },
];

const libraryLinks = [
  { label: "Your Library", href: "/library" },
  { label: "Listening Stats", href: "/stats" },
  { label: "Spotify Import", href: "/import" },
  { label: "Settings", href: "/settings" },
  { label: "Sign In", href: "/login" },
];

function FooterLinks({ title, links }: { title: string; links: typeof discoveryLinks }) {
  return (
    <div>
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/35">{title}</h2>
      <ul className="mt-3 space-y-2.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="inline-flex min-h-8 items-center text-sm text-white/55 transition-colors duration-200 hover:text-white"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative mt-auto -mx-4 overflow-hidden border-t border-white/[0.07] bg-[var(--color-background)] px-4 pt-10 md:-mx-6 md:px-6 md:pt-12">
      <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-2 gap-8 pb-8 sm:grid-cols-2 md:grid-cols-12 md:gap-8">
        <div className="col-span-2 md:col-span-5">
          <Link href="/" className="inline-block text-2xl font-semibold tracking-tight text-white">
            VixMusic
          </Link>
          <p className="mt-3 max-w-sm text-sm leading-6 text-white/45">
            Find your next favorite, follow the feeling, and keep the music playing.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 text-xs text-white/35">
            <span className="size-1.5 rounded-full bg-[var(--color-accent)] shadow-[0_0_12px_var(--color-accent)]" aria-hidden="true" />
            Made for the music in you
          </p>
        </div>

        <div className="md:col-span-3 md:col-start-7">
          <FooterLinks title="Discover" links={discoveryLinks} />
        </div>
        <div className="md:col-span-3 md:col-start-10">
          <FooterLinks title="Your Music" links={libraryLinks} />
        </div>
      </div>

      <div className="relative z-10 mx-auto flex max-w-7xl flex-col gap-2 border-t border-white/[0.07] py-4 text-xs text-white/35 sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} VixMusic</span>
        <span>Every track has a place.</span>
      </div>

      <p
        aria-hidden="true"
        className="pointer-events-none -mb-[0.16em] select-none text-center text-[clamp(4rem,18vw,14rem)] font-bold leading-[0.76] tracking-[-0.075em] text-transparent [background-clip:text] [-webkit-background-clip:text] [background-image:linear-gradient(to_bottom,rgba(167,139,250,0.2),rgba(124,58,237,0.015)_76%)]"
      >
        VixMusic
      </p>
    </footer>
  );
}
