import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUser, sleeperAvatarUrl } from "@/lib/sleeper";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const { username } = (await request.json()) as { username?: string };
  if (!username) return NextResponse.json({ error: "Missing username" }, { status: 400 });

  let sleeperUser;
  try {
    sleeperUser = await getUser(username);
  } catch {
    return NextResponse.json({ error: "Sleeper user not found" }, { status: 404 });
  }
  if (!sleeperUser?.user_id) {
    return NextResponse.json({ error: "Sleeper user not found" }, { status: 404 });
  }

  return NextResponse.json({
    sleeper_user_id: sleeperUser.user_id,
    sleeper_username: sleeperUser.username,
    display_name: sleeperUser.display_name,
    avatar_url: sleeperAvatarUrl(sleeperUser.avatar),
  });
}
