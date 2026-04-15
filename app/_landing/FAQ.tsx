"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    q: "What sports do you cover?",
    a: "NFL to start. NBA and college football are on the roadmap for next season.",
  },
  {
    q: "Where does the news come from?",
    a: "We ingest the Rotowire player news RSS every 20 minutes and enrich it with weather data, Sleeper matchup info, and historical league data you've built up.",
  },
  {
    q: "Do I need a Sleeper account?",
    a: "Only for fantasy leagues. If you're just following a real NFL team, no account needed — pick your team and go.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel or downgrade from your billing settings at any time. No email, no retention department.",
  },
];

export function FAQ() {
  return (
    <section className="border-t border-border">
      <div className="mx-auto max-w-2xl px-5 py-20">
        <div className="text-center mb-10">
          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-2">
            FAQ
          </div>
          <h2 className="font-display text-3xl md:text-4xl font-bold">
            Questions
          </h2>
        </div>
        <div className="divide-y divide-border border-t border-b border-border">
          {FAQS.map((f, i) => (
            <Item key={i} question={f.q} answer={f.a} />
          ))}
        </div>
      </div>
    </section>
  );
}

function Item({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between py-5 text-left hover:text-accent transition-colors"
      >
        <span className="font-display text-lg font-bold">{question}</span>
        <ChevronDown
          className={cn(
            "h-5 w-5 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <p className="pb-5 pr-8 text-muted-foreground text-sm leading-relaxed">
          {answer}
        </p>
      )}
    </div>
  );
}
