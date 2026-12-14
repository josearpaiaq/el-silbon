import { useEffect, useState } from "react";
import { fetchUserAttributes, signOut } from "aws-amplify/auth";
import { Hub } from "aws-amplify/utils";

export interface Player {
  firstName: string;
  lastName: string;
  /** Public name shown in the ranking: first name + last-name initial (privacy). */
  alias: string;
}

async function loadPlayer(): Promise<Player | null> {
  try {
    const attrs = await fetchUserAttributes();
    const firstName = attrs.given_name ?? "";
    const lastName = attrs.family_name ?? "";
    const alias = `${firstName} ${lastName.charAt(0)}${lastName ? "." : ""}`.trim() || "Forastero";
    return { firstName, lastName, alias };
  } catch {
    return null; // not signed in
  }
}

/** Current signed-in player (null = guest). Updates on sign-in / sign-out. */
export function usePlayer() {
  const [player, setPlayer] = useState<Player | null>(null);

  useEffect(() => {
    void loadPlayer().then(setPlayer);
    return Hub.listen("auth", ({ payload }) => {
      if (payload.event === "signedIn") void loadPlayer().then(setPlayer);
      if (payload.event === "signedOut") setPlayer(null);
    });
  }, []);

  return { player, signOut: () => void signOut() };
}
