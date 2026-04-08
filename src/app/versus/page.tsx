import { redirect } from "next/navigation";
import { VersusPage } from "@/components/versus-page";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function VersusRoute() {
  const user = await getSessionUser();

  if (!user) {
    redirect("/?auth=login&redirect=/versus");
  }

  return <VersusPage initialUser={user} />;
}
