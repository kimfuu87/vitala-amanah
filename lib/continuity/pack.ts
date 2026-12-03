export const starterFields = [
  ["emergency", "Who to call first", "Name, relationship and the contact number you want to share"],
  ["documents", "Where to find originals", "A location or a person who can help find the documents"],
  ["actions", "First things to do", "List up to three practical steps for the first day"],
] as const;

export const optionalFields = [
  ["owner", "About you", "Your preferred name and contact details"],
  ["dependants", "Dependants and care arrangements", "Practical arrangements you want the recipient to know"],
  ["trusted", "Other trusted contacts", "Their names and roles"],
  ["protection", "Insurance or takaful", "Provider and type of cover. Use only a masked reference"],
  ["claims", "Claims contacts", "Who to contact about your policy or certificate"],
  ["assets", "Where to find asset records", "Institution or location. Leave out balances and account numbers"],
  ["commitments", "Household commitments", "Which arrangements need attention, and who handles them"],
  ["employer", "Employer or HR", "Who can help with workplace benefits or emergency leave"],
  ["medical", "Care information", "Only information you intend to disclose"],
  ["professionals", "Professional contacts", "Who to contact for qualified help"],
  ["instructions", "Additional instructions", "Anything else your family should know"],
] as const;

export const packFields = [...starterFields, ...optionalFields];
export type PackKey = (typeof packFields)[number][0];
export type PackSections = Partial<Record<PackKey, string>>;
export const packTextLimit = 480;
const legacyKeys: Partial<Record<PackKey, string>> = {
  dependants: "spouse_dependants",
  instructions: "personal_instructions",
  actions: "immediate_action_checklist",
};

export function readableSections(sections: Record<string, unknown> | null | undefined): PackSections {
  const result: PackSections = {};
  for (const [key] of packFields) {
    const primary = sections?.[key];
    const old = legacyKeys[key];
    const text = typeof primary === "string" ? primary : old ? sections?.[old] : undefined;
    if (typeof text === "string" && text.trim()) result[key] = text.trim().slice(0, packTextLimit);
  }
  return result;
}

export function starterProgress(sections: PackSections) {
  return Math.round((starterFields.filter(([key]) => !!sections[key]).length / starterFields.length) * 100);
}

export function writePackLines(sections: PackSections, selected: readonly string[]) {
  return packFields.flatMap(([key, label]) => {
    const value = sections[key];
    return value && selected.includes(key) ? [{ heading: label, value }] : [];
  });
}

export const checklistTemplates = {
  admission: {
    label: "Hospital admission",
    tasks: [
      "Confirm who will be the family's main contact",
      "Locate the insurance or takaful details",
      "Arrange transport, care for dependants and other household commitments",
      "Contact the insurer or benefits administrator about required documents",
    ],
  },
  bereavement: {
    label: "Bereavement",
    tasks: [
      "Agree on who will coordinate the family",
      "Locate original documents and contact the relevant professional",
      "Check for policies or certificates through Semak Kasih",
      "Check eGUMIS and keep a record of any follow-up",
    ],
  },
} as const;

export const officialServices = [
  ["Semak Kasih", "https://www.mycoverage.my/en/", "Check potential life insurance and family takaful benefits"],
  ["eGUMIS", "https://egumis.anm.gov.my/", "Search and follow up on unclaimed money"],
  ["KWSP nominations", "https://www.kwsp.gov.my/en/member/account-centre/nomination", "Review current nomination instructions"],
] as const;
