import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { createClient } from "@/lib/supabase/server";
import { packFields, readableSections, writePackLines } from "@/lib/continuity/pack";

export const runtime = "nodejs";
type ReportRequest = { reportType?: string; includedSections?: string[]; redacted?: boolean; scope?: string };
type Line = { heading?: boolean; text: string };
const clean = (value: unknown) => String(value ?? "Not recorded").normalize("NFC").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, " ").replace(/[^\S\n]+/g, " ").trim();
const money = (value: unknown) => `RM ${Number(value || 0).toLocaleString("en-MY", { maximumFractionDigits: 0 })}`;
const mask = (value: unknown) => {
  const valueText = clean(value);
  return valueText.length > 4 ? `****${valueText.slice(-4)}` : "Withheld";
};
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in is required." }, { status: 401, headers: privateHeaders });
  const body = await request.json().catch(() => null) as ReportRequest | null;
  if (!body || (body.includedSections && (!Array.isArray(body.includedSections) || body.includedSections.some(key => typeof key !== "string")))) {
    return Response.json({ error: "Choose valid report sections." }, { status: 400, headers: privateHeaders });
  }
  const scope = body.scope || "owner";
  if (scope !== "owner" && !/^[0-9a-f-]{36}$/i.test(scope)) {
    return Response.json({ error: "Choose a valid workspace." }, { status: 400, headers: privateHeaders });
  }
  const isFamily = body.reportType !== "professional-review";
  const reportType = isFamily ? "family-pack" : "professional-review";
  const redacted = isFamily || body.redacted !== false;
  const lines: Line[] = [];
  let packId: string | null = null;
  let included: string[] = [];
  const add = (title: string, values: string[]) => {
    lines.push({ heading: true, text: title });
    for (const text of values.length ? values : ["Not recorded"]) lines.push({ text });
  };

  if (isFamily) {
    const { data: pack, error } = await supabase.from("family_packs").select("id,sections").eq("owner_id",user.id)
      .eq("profile_scope",scope).is("deleted_at",null).maybeSingle();
    if (error) return Response.json({ error: "The Family Pack could not be loaded." }, { status: 500, headers: privateHeaders });
    included = packFields.map(([key]) => key).filter(key => !body.includedSections || body.includedSections.includes(key));
    const selected = writePackLines(readableSections(pack?.sections), included);
    if (!selected.length) return Response.json({ error: "Save at least one selected Family Pack section first." }, { status: 400, headers: privateHeaders });
    packId = pack?.id ?? null;
    for (const {heading, value} of selected) add(heading, [clean(value)]);
  } else {
    const { data: profile, error } = await supabase.from("profiles").select("full_name,plan").eq("id",user.id).maybeSingle();
    if (error) return Response.json({ error: "Your subscription could not be checked." }, { status: 500, headers: privateHeaders });
    if (profile?.plan !== "pro" && profile?.plan !== "family") {
      return Response.json({ error: "Professional review reports are included with Pro and Family. Your Family Pack PDF remains available." }, { status: 403, headers: privateHeaders });
    }
    // Filter every underlying query by the owner and selected profile.
    const scoped = (table: string, fields: string) => {
      const query = supabase.from(table).select(fields).eq("owner_id",user.id);
      return scope === "owner" ? query.is("family_member_id",null) : query.eq("family_member_id",scope);
    };
    const results = await Promise.all([
      scoped("contacts","name,relationship,phone,email"),
      scoped("policies","provider,policy_type,masked_number,coverage"),
      scoped("assets","name,category,value"),
      scoped("liabilities","name,balance,monthly_payment"),
      scoped("legacy_records","title,record_type,status"),
      scoped("document_records","name,original_location,expiry_date").is("deleted_at",null),
      supabase.from("family_packs").select("id,sections").eq("owner_id",user.id).eq("profile_scope",scope).is("deleted_at",null).maybeSingle(),
    ]);
    if (results.some(result => result.error)) return Response.json({ error: "Report data could not be loaded." }, { status: 500, headers: privateHeaders });
    const [contacts, policies, assets, liabilities, legacy, documents] = results.slice(0,6).map(result => (result.data ?? []) as unknown as Record<string,unknown>[]);
    const pack = results[6].data as { id: string; sections: Record<string, unknown> } | null;
    packId = pack?.id ?? null;
    const sections = readableSections(pack?.sections);
    const groups: [string, string, string[]][] = [
      ["owner","Owner information",[clean(profile?.full_name)]],
      ["family","Dependants and care arrangements",[clean(sections.dependants)]],
      ["contacts","Emergency and trusted contacts",contacts.map(c => `${clean(c.name)} - ${clean(c.relationship)} - ${redacted ? mask(c.phone || c.email) : clean(c.phone || c.email)}`)],
      ["protection","Insurance and takaful",policies.map(p => `${clean(p.provider)} - ${clean(p.policy_type)} - ${mask(p.masked_number)} - ${redacted ? "Coverage withheld" : money(p.coverage)}`)],
      ["assets","Asset summary",assets.map(a => `${clean(a.name)} - ${clean(a.category)} - ${redacted ? "Value withheld" : money(a.value)}`)],
      ["liabilities","Liabilities and commitments",liabilities.map(l => `${clean(l.name)} - ${redacted ? "Amounts withheld" : money(l.balance) + " outstanding, " + money(l.monthly_payment) + " monthly"}`)],
      ["legacy","Legacy, nomination and hibah records",legacy.map(l => `${clean(l.title)} - ${clean(l.record_type)} - ${clean(l.status)}`)],
      ["professionals","Professional contacts",[clean(sections.professionals)]],
      ["documents","Original document locations",documents.map(d => `${clean(d.name)} - ${redacted ? "Location withheld" : clean(d.original_location)} - Expiry ${clean(d.expiry_date)}`)],
      ["instructions","Owner instructions and immediate actions",[clean(sections.instructions),clean(sections.actions)]],
    ];
    for (const [key, title, values] of groups) {
      if (!body.includedSections || body.includedSections.includes(key)) { included.push(key); add(title, values); }
    }
    if (!included.length) return Response.json({ error: "Choose at least one report section." }, { status: 400, headers: privateHeaders });
  }

  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const reportId = `VA-${crypto.randomUUID().slice(0,8).toUpperCase()}`;
  const pageSize: [number, number] = [595.28, 841.89];
  let page = pdf.addPage(pageSize), y = 790, pageNumber = 1;
  const footer = () => page.drawText(`Confidential | ${reportId} | Page ${pageNumber}`, { x: 42, y: 25, size: 8, font: regular });
  const addPage = () => { footer(); page = pdf.addPage(pageSize); pageNumber++; y = 790; };
  page.drawText("VITALA AMANAH", { x: 42, y, size: 11, font: bold, color: rgb(.02,.23,.25) }); y -= 30;
  page.drawText(isFamily ? "Family Pack" : "Professional Review Pack", { x: 42, y, size: 22, font: bold }); y -= 22;
  const time = new Date().toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" });
  page.drawText(`Generated ${time} MYT | ${isFamily ? "Owner-selected sections" : redacted ? "Structured values masked" : "Detailed values included"}`, { x: 42, y, size: 9, font: regular });
  y -= 28;

  for (const line of lines) {
    const font = line.heading ? bold : regular, size = line.heading ? 13 : 10;
    if (line.heading) { if (y < 95) addPage(); y -= 6; }
    for (const paragraph of clean(line.text).split("\n")) {
      let row = "";
      const draw = () => { if (y < 62) addPage(); if (row) page.drawText(row.trimEnd(), { x: 42, y, size, font }); y -= size + 4; row = ""; };
      for (const [index, word] of paragraph.split(" ").entries()) {
        if (index && row) row += " ";
        for (const char of word) {
          if (font.widthOfTextAtSize(row + char, size) > 505) draw();
          row += char;
        }
      }
      draw();
    }
    y -= 4;
  }
  if (y < 88) addPage();
  page.drawText("This pack is for organising information. It does not establish ownership, authority or claim eligibility.", { x: 42, y, size: 8, font: regular });
  footer();
  const audit = await supabase.from("report_events").insert({
    owner_id: user.id, family_pack_id: packId, report_type: reportType,
    report_id: reportId, included_sections: included, redacted, status: "downloaded",
  });
  if (audit.error) return Response.json({ error: "The report could not be recorded. Please try again." }, { status: 500, headers: privateHeaders });
  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: { ...privateHeaders, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${reportType}-${reportId}.pdf"` },
  });
}
