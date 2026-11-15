import type { FieldRoles } from "./model";

// The field that plays each role, from `backlogFields.typeFields` (002/FR-007, API-PROC-3).
// A role the process does not define stays undefined ("none").

const ROLES: Record<keyof FieldRoles, string> = {
  effort: "Effort",
  order: "Order",
  activity: "Activity",
  remainingWork: "RemainingWork",
  team: "Team",
};

export function fieldRoles(typeFields: Readonly<Record<string, string>> | undefined): FieldRoles {
  const roles: FieldRoles = {};
  for (const [role, key] of Object.entries(ROLES) as [keyof FieldRoles, string][]) {
    const value = typeFields?.[key];
    if (value) roles[role] = value;
  }
  return roles;
}
