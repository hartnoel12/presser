import Link from "next/link";
import { Masthead } from "@/components/layout/Masthead";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Zap, Flame, ChevronDown } from "lucide-react";
import { FAQ } from "./_landing/FAQ";
import { createClient } from "@/lib/supabase/server";

export default async function Landing() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const signedIn = !!user;

  return (
    <div>
      <nav className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 py-4 flex items-center justify-between">
          <Masthead size="sm" />
          <div className="flex items-center gap-3">
            {signedIn ? (
              <Link href="/dashboard">
                <Button size="sm">Dashboard →</Button>
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm text-muted-foreground hover:text-foreground"
                >
                  Sign in
                </Link>
                <Link href="/signup">
                  <Button size="sm">Start free</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <Hero />
      <Features />
      <Sample />
      <LeagueLetterSample />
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
        Sharp, specific briefings for fantasy managers and real fans.
        Injuries, weather, matchups — filtered to what you actually care
        about. No filler, no homework.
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
          <Badge variant="accent">Thursday + gameday</Badge>
        </div>
        <h2 className="font-display text-3xl font-bold mb-3">Personal Pulse</h2>
        <p className="text-muted-foreground leading-relaxed">
          For fantasy: Thursday morning, tuned for TNF lineup locks and the
          week ahead. For the NFL teams you follow: the morning of their game.
          Injury flags, weather, opponent matchups, one clear call. No
          noise on non-game days.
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
            What Mike gets this week
          </h2>
          <p className="mt-3 text-muted-foreground">
            Mike follows the Patriots + his league &ldquo;The Gridiron Gauntlet.&rdquo;
            His fantasy briefing hits Thursday morning; his Patriots briefing
            hits Sunday.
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
            Thursday · Week 10 prep
          </p>

          <div className="prose-editorial">
            <h2>Gridiron Gauntlet · Week 10 prep</h2>
            <p>
              🚨 <strong>Injury concern:</strong> Puka Nacua popped up
              <em> limited</em> on Wednesday with an ankle. Expected to play,
              but monitor 11:30 ET inactives before locking him in.
            </p>
            <p>
              🌧️ <strong>Weather:</strong> Rain + 17mph gusts forecast in
              Chicago at kickoff. Caleb Williams&apos;s completion rate in
              15+mph gusts this season: 54% vs. his 64% baseline. Your flex
              lean takes a hit.
            </p>
            <p>
              ✅ <strong>Matchup lean:</strong> Your TE draws Washington —
              30th in fantasy points allowed to the position. Your opponent&apos;s
              TE faces Baltimore — 3rd. Net: you&apos;re up.
            </p>
            <p>
              <strong>Action:</strong> Start Nacua if he clears inactives,
              otherwise slot Rashid Shaheed into flex. The waiver kicker
              you&apos;ve been streaming can go — Brandon Aubrey is available.
            </p>

            <h2>Patriots · Sunday vs. Bills</h2>
            <p>
              Patriots open as <strong>4.5-point home dogs</strong>. Drake
              Maye was full-go Wednesday after the shoulder scare. Buffalo&apos;s
              secondary is thin — Taron Johnson still in concussion protocol.
            </p>
            <p>
              <strong>Story to watch:</strong> Rhamondre Stevenson&apos;s
              touches. He&apos;s averaged 19 over the last three weeks. If
              McDaniels pivots to the pass early, that&apos;s a bad sign.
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

function LeagueLetterSample() {
  return (
    <section
      id="league-letter"
      className="border-t border-border py-16 md:py-24"
    >
      <div className="mx-auto max-w-3xl px-5">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 mb-2">
            <Badge variant="accent">Pro · Thursday</Badge>
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-bold">
            The League Letter
          </h2>
          <p className="mt-3 text-muted-foreground max-w-xl mx-auto">
            A weekly column about your fantasy league. Power rankings, trade
            analysis, playoff odds, multi-season lore. We&apos;ve been
            covering your league all year. We have receipts.
          </p>
        </div>

        <article className="bg-card border border-border p-6 md:p-8">
          <div className="text-center border-b border-border pb-4 mb-5">
            <Masthead size="sm" href={null} />
          </div>

          <div className="text-xs uppercase tracking-[0.14em] text-accent mb-2">
            Thursday · Week 10 recap
          </div>
          <h3 className="font-display text-2xl font-bold mb-6">
            Ryan owns Alex now. It&apos;s just what we&apos;re doing.
          </h3>

          {/* Recap matchup */}
          <div className="border-l-2 border-accent pl-4 py-3 mb-6 bg-accent/5">
            <div className="flex justify-between items-center mb-1">
              <span className="font-display text-lg font-bold">Ryan</span>
              <span className="font-display text-2xl font-bold text-accent">
                121.3
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="font-display text-lg text-muted-foreground">
                Alex
              </span>
              <span className="font-display text-2xl text-muted-foreground">
                118.6
              </span>
            </div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-2">
              Ryan wins by 2.7
            </div>
            <div className="text-sm text-foreground mt-3 pt-3 border-t border-border">
              Alex&apos;s kicker missed a 28-yard chip shot in the third.
              That&apos;s <strong>3 points</strong> on a 2.7-point loss — the
              exact margin, plus interest. Third meeting between these two in
              two seasons. Third one Alex has lost by a single digit.
            </div>
          </div>

          {/* Power rankings teaser */}
          <div className="mb-6">
            <div className="text-[10px] uppercase tracking-[0.2em] text-accent mb-2 pb-1 border-b border-border">
              Power rankings
            </div>
            <div className="space-y-2.5">
              <div className="flex items-start gap-3">
                <div className="font-display text-2xl font-bold text-accent w-6">
                  1
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold">
                    Ryan{" "}
                    <span className="text-muted-foreground font-normal text-xs ml-1">
                      7-1 · 125 ppg
                    </span>
                  </div>
                  <div className="text-xs text-foreground mt-0.5">
                    The ceiling is unknowable. The floor is &ldquo;beating
                    Alex&rdquo; and we&apos;ve seen the floor plenty.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="font-display text-2xl font-bold text-accent w-6">
                  2
                </div>
                <div className="flex-1">
                  <div className="text-sm font-semibold">
                    Kyle{" "}
                    <span className="text-muted-foreground font-normal text-xs ml-1">
                      6-2 · 118 ppg
                    </span>
                    <span className="text-accent text-[10px] uppercase tracking-[0.12em] ml-2">
                      FRAUD WATCH
                    </span>
                  </div>
                  <div className="text-xs text-foreground mt-0.5">
                    Luck score +0.18 means the schedule has been gentle.
                    Week 11 brings the reaper.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Trade analysis */}
          <div className="border-l-2 border-accent pl-4 py-3 mb-6 bg-accent/5">
            <span className="inline-block px-2 py-0.5 text-[10px] border border-accent text-accent tracking-[0.14em] mb-2">
              LOPSIDED
            </span>
            <div className="grid grid-cols-2 gap-4 mb-3">
              <div>
                <div className="font-display font-bold text-sm">Jake</div>
                <div className="text-[11px] text-muted-foreground">
                  48.1 KTC value received
                </div>
                <ul className="text-sm mt-1 list-disc pl-4">
                  <li>Puka Nacua</li>
                </ul>
              </div>
              <div>
                <div className="font-display font-bold text-sm">Sam</div>
                <div className="text-[11px] text-muted-foreground">
                  21.4 KTC value received
                </div>
                <ul className="text-sm mt-1 list-disc pl-4">
                  <li>Zach Charbonnet</li>
                  <li>2027 3rd</li>
                </ul>
              </div>
            </div>
            <div className="text-sm text-foreground">
              In a dynasty league, this is a heist. Sam is either quietly
              tanking for picks or got convinced by a text message chain at
              2am. Either way: Jake just lapped the field.
            </div>
          </div>

          {/* Preview matchup */}
          <div className="border-l-2 border-border pl-4 py-3 mb-6">
            <div className="text-[10px] uppercase tracking-[0.14em] text-accent mb-1">
              Playoff push
            </div>
            <div className="font-display font-bold text-sm mb-2">
              Jake <span className="text-muted-foreground font-normal">(4-4)</span>{" "}
              vs Dan{" "}
              <span className="text-muted-foreground font-normal">(4-4)</span>
            </div>
            <div className="text-sm text-foreground">
              Last meeting (Week 3): Jake won by 1.8 after Dan benched
              Chase Brown for a 26-point game. Dan has not replied to the
              group chat since.
            </div>
            <div className="text-xs text-muted-foreground italic mt-2">
              H2H all-time: Jake leads 4-1 — won by single digits three of
              those four.
            </div>
          </div>

          <div className="text-xs text-muted-foreground text-center pt-3 border-t border-border">
            Plus: NFL games to watch · Playoff race Monte Carlo · Injury
            callouts woven into every block
          </div>
        </article>

        <div className="mt-6 text-center">
          <Link href="/signup">
            <Button size="lg">Start a league letter →</Button>
          </Link>
        </div>
      </div>
    </section>
  );
}

const PRICING = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    features: [
      "1 league or team",
      "Personal Pulse (Thursday + gameday)",
      "Email only",
    ],
  },
  {
    name: "Starter",
    price: "$6",
    period: "per month",
    features: [
      "Up to 3 leagues",
      "Personal Pulse (Thursday + gameday)",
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
      "1 League Letter",
      "Manager nicknames",
      "Email + SMS delivery",
    ],
  },
  {
    name: "Commish",
    price: "$29",
    period: "per month",
    features: [
      "Everything in Pro",
      "Unlimited League Letters",
      "Run every league you're in",
      "Priority support",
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
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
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
