"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  connectSleeperAccount,
  disconnectSleeperAccount,
  connectEspnAccount,
  disconnectEspnAccount,
} from "./actions";
import type { EspnConnection, SleeperConnection } from "@/types";

export function ConnectedAccounts({
  initialSleeper,
  initialEspn,
}: {
  initialSleeper: SleeperConnection | null;
  initialEspn: EspnConnection | null;
}) {
  return (
    <div className="space-y-6">
      <SleeperRow initial={initialSleeper} />
      <div className="border-t border-border" />
      <EspnRow initial={initialEspn} />
    </div>
  );
}

function SleeperRow({ initial }: { initial: SleeperConnection | null }) {
  const [sleeper, setSleeper] = useState<SleeperConnection | null>(initial);
  const [username, setUsername] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function connect() {
    setStatus(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/sleeper/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed");

        await connectSleeperAccount({
          sleeper_user_id: data.sleeper_user_id,
          sleeper_username: data.sleeper_username,
          avatar_url: data.avatar_url,
        });
        setSleeper({
          id: "local",
          user_id: "local",
          sleeper_user_id: data.sleeper_user_id,
          sleeper_username: data.sleeper_username,
          avatar_url: data.avatar_url,
          connected_at: new Date().toISOString(),
        });
        setUsername("");
        setStatus("Connected.");
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "Failed to connect");
      }
    });
  }

  function disconnect() {
    setStatus(null);
    startTransition(async () => {
      try {
        await disconnectSleeperAccount();
        setSleeper(null);
        setStatus("Disconnected.");
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "Failed to disconnect");
      }
    });
  }

  if (sleeper) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          {sleeper.avatar_url && (
            <Image
              src={sleeper.avatar_url}
              alt=""
              width={40}
              height={40}
              className="border border-border"
              unoptimized
            />
          )}
          <div className="flex-1">
            <div className="text-sm font-medium">@{sleeper.sleeper_username}</div>
            <div className="text-xs text-muted-foreground">
              Sleeper · connected
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={disconnect}
            disabled={pending}
          >
            Disconnect
          </Button>
        </div>
        {status && <p className="text-xs text-muted-foreground">{status}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Connect your Sleeper account to enable fantasy briefings.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="sleeper-username">Sleeper username</Label>
        <div className="flex gap-2">
          <Input
            id="sleeper-username"
            placeholder="your_sleeper_name"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <Button onClick={connect} disabled={!username || pending}>
            {pending ? "…" : "Connect"}
          </Button>
        </div>
      </div>
      {status && <p className="text-sm text-destructive">{status}</p>}
    </div>
  );
}

function EspnRow({ initial }: { initial: EspnConnection | null }) {
  const [espn, setEspn] = useState<EspnConnection | null>(initial);
  const [swid, setSwid] = useState("");
  const [espnS2, setEspnS2] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function connect() {
    setStatus(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/espn/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ swid, espn_s2: espnS2 }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Failed");

        await connectEspnAccount({
          swid: data.swid,
          espn_s2: data.espn_s2,
          espn_user_id: data.espn_user_id,
          espn_display_name: data.espn_display_name,
        });
        setEspn({
          id: "local",
          user_id: "local",
          swid: data.swid,
          espn_s2: data.espn_s2,
          espn_user_id: data.espn_user_id,
          espn_display_name: data.espn_display_name,
          connected_at: new Date().toISOString(),
        });
        setSwid("");
        setEspnS2("");
        setStatus("Connected.");
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "Failed to connect");
      }
    });
  }

  function disconnect() {
    setStatus(null);
    startTransition(async () => {
      try {
        await disconnectEspnAccount();
        setEspn(null);
        setStatus("Disconnected.");
      } catch (err) {
        setStatus(err instanceof Error ? err.message : "Failed to disconnect");
      }
    });
  }

  if (espn) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <div className="text-sm font-medium">
              {espn.espn_display_name ?? "ESPN account"}
            </div>
            <div className="text-xs text-muted-foreground">
              ESPN · connected
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={disconnect}
            disabled={pending}
          >
            Disconnect
          </Button>
        </div>
        {status && <p className="text-xs text-muted-foreground">{status}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Connect ESPN by pasting your <code>SWID</code> and <code>espn_s2</code>{" "}
        cookies. In a browser logged into fantasy.espn.com, open DevTools →
        Application → Cookies → espn.com and copy both values.
      </p>
      <div className="grid gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="espn-swid">SWID</Label>
          <Input
            id="espn-swid"
            placeholder="{XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX}"
            value={swid}
            onChange={(e) => setSwid(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="espn-s2">espn_s2</Label>
          <Input
            id="espn-s2"
            placeholder="AEB…"
            value={espnS2}
            onChange={(e) => setEspnS2(e.target.value)}
          />
        </div>
        <div>
          <Button
            onClick={connect}
            disabled={!swid || !espnS2 || pending}
          >
            {pending ? "…" : "Connect ESPN"}
          </Button>
        </div>
      </div>
      {status && <p className="text-sm text-destructive">{status}</p>}
    </div>
  );
}
