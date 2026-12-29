export type ServiceForm = "contact" | "partners" | "grants";
export const packets: Record<ServiceForm, { name: string; instructions: string; fields: [string, string, string] }> = {
  contact: {
    name: "Support request",
    instructions: "Describe the problem and save a note to give to the person who runs this installation. Only include details you are comfortable sharing.",
    fields: ["Tool or page", "What you tried", "What happened"],
  },
  partners: {
    name: "Partnership brief",
    instructions: "Prepare a brief for a collaborator. Describe what each person contributes and who will handle approvals.",
    fields: ["Project name", "Deliverables and dates", "Roles, permissions and review"],
  },
  grants: {
    name: "Project proposal",
    instructions: "Prepare a proposal you can send to a funding programme of your choice. Check the programme’s requirements separately.",
    fields: ["Project name", "Purpose and audience", "Budget, milestones and outcome"],
  },
};

export function packetText(kind: ServiceForm, fields: string[]) {
  if (fields.length !== 3 || fields.some(value => !value.trim() || value.trim().length > 800)) return "";
  const form = packets[kind];
  return [form.name, ...form.fields.map((label, index) => label + "\n" + fields[index].trim())].join("\n\n") + "\n";
}

/** All rates come from the visitor. Never infer that an absent or unknown provider price is zero. */
export function estimateSpend(count: string, unit: string, fixed: string) {
  if (![count, unit, fixed].every(value => /^\d{1,7}(\.\d{1,6})?$/.test(value.trim()))) return null;
  if (!Number.isInteger(+count)) return null;
  const variable = +count * Math.round(+unit * 1e6);
  const total = variable + Math.round(+fixed * 1e6);
  if (!Number.isSafeInteger(total)) return null;
  return { variable: variable / 1e6, total: total / 1e6 };
}
