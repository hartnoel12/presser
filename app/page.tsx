import Link from "next/link";
import { Masthead } from "@/components/layout/Masthead";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Zap, Flame, ChevronDown } from "lucide-react";
import { FAQ } from "./_landing/FAQ";

export default function Landing() {
  return (
    <div>
      <nav className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-4 flex items-center justify-between">
          <Masthead size="sm" />
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Sign in
            </Link>
            <Link href="/signup">
              <Button size="sm">Start free</Button>
            </Link>
          </div>
        </div>
      </nav>

      <Hero />
      <Features />
      <Sample />
      <Pricing />
      <FAQ />
      <Footer />
    </div>
  );
}

function Hero() {
  return (
    <section className="mx-auto max-w-3xl px-5 py-20 md:py-28 text-center">
      <div className="mb-8">
        <Masthead size="xl" href={null} />
      </div>
      <h1 className="font-display text-2xl md:text-4xl font-bold tracking-tight">
        Your teams. Your players. One morning briefing.
      </h1>
      <p className="mt-4 text-muted-foreground max-w-xl mx-auto text-lg leading-relaxed">
        AI-written daily digests for fantasy managers and real fans. Injuries,
        weather, matchups — filtered to what you actually care about.
      </p>
      <div className="mt-8 flex items-center justify-center gap-3">
        <Link href="/signup">
          <Button size="lg">Start free →</Button>
        </Link>
        <a href="#sample">
          <Button size="lg" variant="outline">
            See a sample <ChevronDown className="h-4 w-4" />
          </Button>
        </a>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section className="mx-auto max-w-5xl px-5 py-20 grid gap-10 md:grid-cols-2 border-t border-border">
      <div>
        <div className="inline-flex items-center gap-2 mb-3 text-accent">
          <Zap className="h-5 w-5" />
          <Badge variant="accent">Daily</Badge>
        </div>
        <h2 className="font-display text-3xl font-bold mb-3">Personal Pulse</h2>
        <p className="text-muted-foreground leading-relaxed">
          Every morning, a short briefing tailored to your roster and your team.
          Injury flags, weather alerts, opponent news, and one clear recommendation
          per section. No scrolling five sites at 7am.
        </p>
      </div>
      <div>
        <div className="inline-flex items-center gap-2 mb-3 text-accent">
          <Flame className="h-5 w-5" />
          <Badge variant="accent">Weekly</Badge>
        </div>
        <h2 className="font-display text-3xl font-bold mb-3">League Letter</h2>
        <p className="text-muted-foreground leading-relaxed">
          Thursday mornings, your league gets a column: week recap, power
          rankings, matchup of the week, and — most importantly — lore. Who&apos;s
          unlucky, who&apos;s cooked, who won&apos;t stop talking trash.
        </p>
      </div>
    </section>
  );
}

function Sample() {
  return (
    <section
      id="sample"
      className="bg-muted/30 border-y border-border py-16 md:py-24"
    >
      <div className="mx-auto max-w-2xl px-5">
        <div className="text-center mb-10">
          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-2">
            Sample briefing
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-bold">
            What Mike gets every morning
          </h2>
          <p className="mt-3 text-muted-foreground">
            Mike follows the Patriots + his league &ldquo;The Gridiron Gauntlet.&rdquo;
            Here&apos;s his Wednesday briefing.
          </p>
        </div>

        <article className="bg-card border border-border p-6 md:p-8">
          <div className="text-center border-b border-border pb-4 mb-5">
            <Masthead size="sm" href={null} />
          </div>
          <h3 className="font-display text-2xl font-bold mb-1">
            Good morning, Mike. Here&apos;s your Presser.
          </h3>
          <p className="text-xs text-muted-foreground uppercase tracking-[0.14em] mb-6">
            Wednesday · November 13
          </p>

          <div className="prose-editorial">
            <h2>Gridiron Gauntlet · Week 10 prep</h2>
            <p>
              🚨 <strong>Injury concern:</strong> DeVonta Smith is
              <em> questionable</em> with a hamstring strain — practiced
              limited Monday and Tuesday. Expected to play, but monitor 11:30
              ET inactives before locking him in.
            </p>
            <p>
              🌧️ <strong>Weather:</strong> Rain + 18mph gusts forecast in
              Cleveland at kickoff. Nick Chubb&apos;s historical under/over in
              these conditions: 14 carries for 52. Fade your flex lean here.
            </p>
            <p>
              ✅ <strong>Matchup lean:</strong> Your TE draws the league&apos;s
              softest coverage (Commanders, 28th DVOA vs TE). Your opponent&apos;s
              TE faces SF&apos;s top-ranked unit. Advantage, you.
            </p>
            <p>
              <strong>Action:</strong> Start Smith if he clears inactives,
              otherwise slot Pickens into flex. Cut the kicker you&apos;ve been
              streaming — Tucker is available.
            </p>

            <h2>Patriots · Sunday vs. Bills</h2>
            <p>
              Patriots open as <strong>4.5-point home dogs</strong>. Key note:
              Mac Jones returned to practice full after missing Wednesday.
              Buffalo&apos;s secondary is thin — Taron Johnson still in
              concussion protocol.
            </p>
            <p>
              <strong>Story to watch:</strong> Rhamondre Stevenson&apos;s
              touches. He&apos;s averaged 22 the last three weeks. If Bill O&apos;s
              gameplan pivots to the pass early, that&apos;s a bad sign.
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-border text-xs text-muted-foreground text-center">
            The Presser · Your teams. Your players. One briefing.
          </div>
        </article>
      </div>
    </section>
  );
}

const PRICING = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    features: ["1 league or team", "Daily Personal Pulse", "Email only"],
  },
  {
    name: "Starter",
    price: "$6",
    period: "per month",
    features: [
      "Up to 3 leagues",
      "Daily Personal Pulse",
      "Email + SMS delivery",
    ],
    highlight: true,
  },
  {
    name: "Pro",
    price: "$15",
    period: "per month",
    features: [
      "Unlimited leagues",
      "League Letter weekly",
      "Manager nicknames",
      "Email + SMS delivery",
    ],
  },
];

function Pricing() {
  return (
    <section className="mx-auto max-w-5xl px-5 py-20 md:py-24">
      <div className="text-center mb-10">
        <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-2">
          Pricing
        </div>
        <h2 className="font-display text-3xl md:text-4xl font-bold">
          Simple plans. No ads. No newsroom.
        </h2>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {PRICING.map((p) => (
          <div
            key={p.name}
            className={
              p.highlight
                ? "bg-card border border-accent p-6 relative"
                : "bg-card border border-border p-6 relative"
            }
          >
            {p.highlight && (
              <div className="absolute -top-2.5 left-4">
                <Badge variant="accent">Most popular</Badge>
              </div>
            )}
            <div className="font-display text-xl font-bold">{p.name}</div>
            <div className="mt-2 mb-4">
              <span className="font-display text-4xl font-bold">{p.price}</span>
              <span className="text-xs text-muted-foreground ml-1">
                {p.period}
              </span>
            </div>
            <ul className="space-y-2 mb-6">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm">
                  <Check className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                  {f}
                </li>
              ))}
            </ul>
            <Link href="/signup" className="block">
              <Button
                className="w-full"
                variant={p.highlight ? "primary" : "secondary"}
              >
                Start on {p.name} →
              </Button>
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-6xl px-5 py-10 flex flex-col items-center gap-3 text-center">
        <Masthead size="sm" href={null} />
        <p className="text-xs text-muted-foreground">
          Your teams. Your players. One briefing.
        </p>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <a href="#" className="hover:text-foreground">Privacy</a>
          <a href="#" className="hover:text-foreground">Terms</a>
          <a href="mailto:hello@thepresser.app" className="hover:text-foreground">
            Contact
          </a>
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          © {new Date().getFullYear()} The Presser
        </p>
      </div>
    </footer>
  );
}
