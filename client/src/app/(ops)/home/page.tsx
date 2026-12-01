"use client";

import { OperatorHome } from "@/components/home/operator-home";
import { ProprietorHome } from "@/components/home/proprietor-home";
import { SupervisorHome } from "@/components/home/supervisor-home";
import { TechnicianHome } from "@/components/home/technician-home";
import { useUser } from "@/stores/session";

/** Each role lands on its own workspace. */
export default function HomePage() {
  const { role } = useUser();
  if (role === "proprietor") return <ProprietorHome />;
  if (role === "supervisor") return <SupervisorHome />;
  if (role === "technician") return <TechnicianHome />;
  return <OperatorHome />;
}
