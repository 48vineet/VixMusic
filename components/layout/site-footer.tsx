import Link from "next/link";

import { Aurora } from "@/components/ui/aurora";
import { Reveal } from "@/components/ui/reveal";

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
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{title}</h2>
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
    // -mb-28 undoes main's bottom padding so the glow starts at the very bottom edge
    <footer className="page-bleed page-gutters md:page-line @container relative mt-auto -mb-28 overflow-hidden pt-10 md:pt-12">
      {/* Fades in from the page's light rays, so there is no line where the footer starts */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent to-[var(--color-background)] to-[16rem]" />
      {/* The light rises to about 75% of the footer, then sinks back into the dark at the bottom */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-violet-300/15 to-transparent" />
        <Aurora
          className="absolute inset-0"
          direction="bottom"
          colorStops={["#c4b5fd", "#8b5cf6", "#c4b5fd"]}
          amplitude={0.6}
          blend={0.5}
          height={0.75}
          glow={0.6}
          opacity={0.35}
          dpr={1}
        />
        <div className="absolute inset-x-0 bottom-0 h-[calc(6rem+12cqw)] bg-linear-to-t from-[var(--color-background)] to-transparent md:h-[14cqw]" />
      </div>

      <Reveal className="relative z-10 grid w-full grid-cols-2 gap-8 pb-8 sm:grid-cols-2 md:grid-cols-12 md:gap-8">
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
      </Reveal>

      <div className="relative z-10 flex flex-col gap-2 border-t border-white/[0.07] py-4 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} VixMusic</span>
        <span>Every track has a place.</span>
      </div>

      {/* The name fills the footer's width and stands on its bottom edge. Its letters go
          from fully transparent at the bottom to solid light grey at the top.
          Phones keep padding because the player card there would cover the whole name. */}
      <Reveal as="p"
        aria-hidden="true"
        className="pointer-events-none relative mt-16 flex select-none justify-between pb-24 text-[17cqw] font-extrabold uppercase leading-[0.73] text-transparent md:mt-20 md:pb-0"
      >
        {Array.from("VixMusic", (letter, index) => (
          // The extra 0.02em keeps the tops and bottoms of round letters inside the gradient
          <span key={index} className="-my-[0.02em] bg-linear-to-t from-transparent from-8% via-[#d6d6de]/35 via-50% to-[#d6d6de] bg-clip-text py-[0.02em]">
            {letter}
          </span>
        ))}
      </Reveal>
    </footer>
  );
}
