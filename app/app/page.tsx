"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/d1/browser";
import PropertyModal from "./property-modal";
import { FamilyPack, type FamilyPackRecord } from "./family-pack";
import { OwnerContinuity, OfficialServices } from "./owner-continuity";
import { AnnualReview, annualReviewCount } from "./annual-review";
import { CalculatorCentre } from "../calculators/calculator-centre";
import { ReviewDigest } from "./review-digest";
import { readableSections, starterProgress } from "@/lib/continuity/pack";
import { malaysiaDate, upcomingReviews, type Review } from "@/lib/continuity/reviews";
import { VitalaGuide } from "./vitala-guide";
import { ClaimsCentre, Documents, OverviewOperationEditor, Professionals, type Claim, type DocumentRecord, type Professional } from "./operations";
import { ReportsCentre } from "./reports-centre";
import { PrivacyControls, type Payment, type Privacy } from "./account-controls";
import { BillingPanel } from "./billing-panel";
import { FoundingProOffer } from "./founding-pro-offer";
import { RetirementPlanner, type RetirementProfile } from "./retirement-planner";
import { FamilyMembers, HouseholdSwitcher, type FamilyMember } from "./family-members";
import { SelectField } from "./select-field";
import { AppearanceSettings } from "../appearance";
import { WorkspaceShell, selectedWorkspaceView, type View } from "./workspace-shell";
import { WorkspaceDashboard, type DashboardTask } from "./workspace-dashboard";
import { WorkspaceTour } from "./workspace-tour";
import type { OverviewRecord, RecordGroup } from "./overview-records";
import { closedClaim, inactivePolicy, overviewDeadlines, type Deadline } from "@/lib/continuity/overview";

type Asset = { id:string; name:string; category:string; value:number; liquidity:string; institution:string|null; notes:string|null; household_id?:string|null; family_member_id?:string|null; visibility?:string; address?:string; state?:string; property_type?:string; ownership_percentage?:number; joint_owner?:string; occupancy?:string; rental_income?:number; rental_manager?:string; rental_manager_contact?:string; tenancy_start?:string; tenancy_end?:string; tenancy_agreement_name?:string; tenancy_status?:string; loan_provider?:string; outstanding_loan?:number; monthly_instalment?:number; interest_rate?:number; loan_maturity?:string; maintenance_fee?:number; title_number?:string; tenure?:string; purchase_price?:number; purchase_date?:string };
type Liability = { id:string; name:string; category:string; balance:number; lender:string|null; monthly_payment:number };
type Policy = { id:string; last_reviewed_at?:string|null; owner_id?: string; provider:string; policy_type:string; masked_number:string|null; coverage:number; premium:number; renewal_date:string|null; status:string; claims_contact:string|null };
type Contact = { id:string; last_reviewed_at?:string|null; owner_id?: string; updated_at?:string; name:string; relationship:string; role:string; phone:string|null; email:string|null; emergency_access:boolean };
type Legacy = { id:string; title:string; record_type:string; status:string; professional:string|null; review_date:string|null; notes:string|null };
type Reminder = { id:string; title:string; due_date:string; category:string; completed:boolean };
type Profile = { full_name:string|null; primary_goal?:string; onboarding_complete:boolean; plan?:string; account_type?:string; household_id?:string|null; billing_cycle?:string; renewal_date?:string; grace_period_ends_at?:string; storage_used_bytes?:number; record_count?:number; stripe_customer_id?:string|null };
type Editing = {type:string;id:string;values:Record<string,unknown>};

const money = (n:number) => new Intl.NumberFormat("en-MY",{style:"currency",currency:"MYR",maximumFractionDigits:0}).format(n);
const date = (s:string|null) => s ? new Intl.DateTimeFormat("en-MY",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(s+"T00:00:00")) : "Not set";
export default function Home(){
  const db=useMemo(()=>createClient(),[]); const [view,setView]=useState<View>("home");
  const [account,setAccount]=useState<{id:string;email?:string}|null>(null);
  const [isAdmin,setIsAdmin]=useState(false);
  const [lifetimePlan,setLifetimePlan]=useState<"pro"|"family"|null>(null);
  const [profile,setProfile]=useState<Profile|null>(null);
  const [trialEnd,setTrialEnd]=useState<string|null>(null);
  const updateTrial = useCallback((trial:{ends_on:string;status:string}|null) => {
    setTrialEnd(trial?.status==="active" ? trial.ends_on : null);
  },[]);
  const applyTrial = useCallback((trial:{plan:"pro"|"family";ends_on:string}) => {
    setProfile(current=>current?.plan==="free" ? {...current,plan:trial.plan,renewal_date:trial.ends_on} : current);
  },[]);
  useEffect(()=>{
    const sync=()=>setView(selectedWorkspaceView(new URLSearchParams(location.search).get("view")));
    sync();
    window.addEventListener("popstate",sync);
    return()=>window.removeEventListener("popstate",sync);
  },[]);
  const [assets,setAssets]=useState<Asset[]>([]),[liabilities,setLiabilities]=useState<Liability[]>([]),[policies,setPolicies]=useState<Policy[]>([]);
  const [contacts,setContacts]=useState<Contact[]>([]),[legacy,setLegacy]=useState<Legacy[]>([]),[reminders,setReminders]=useState<Reminder[]>([]),[retirementProfiles,setRetirementProfiles]=useState<(RetirementProfile&{profile_scope?:string;family_member_id?:string|null})[]>([]);
  const [familyPacks,setFamilyPacks]=useState<(FamilyPackRecord&{profile_scope?:string;family_member_id?:string|null})[]>([]);
  const [claims,setClaims]=useState<Claim[]>([]),[documents,setDocuments]=useState<DocumentRecord[]>([]),[professionals,setProfessionals]=useState<Professional[]>([]);
  const [payments,setPayments]=useState<Payment[]>([]),[privacy,setPrivacy]=useState<Privacy|null>(null);
  const [familyMembers,setFamilyMembers]=useState<FamilyMember[]>([]);
  const [activeScope,setActiveScope]=useState("owner");
  const [loading,setLoading]=useState(true),[error,setError]=useState(""),[errorTitle,setErrorTitle]=useState("Database setup needed"),[modal,setModal]=useState<string|null>(null),[notice,setNotice]=useState("");
  const [editing,setEditing]=useState<Editing|null>(null);
  const [guideOpen,setGuideOpen]=useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourSeen, setTourSeen] = useState(false);
  const tourKey = account ? `vitala-workspace-tour-v1:${account.id}` : null;
  useEffect(() => {
    if (!tourKey || !profile || loading || error || tourSeen) return;
    let seen = false;
    try { seen = localStorage.getItem(tourKey) === "seen"; } catch {}
    setTourSeen(true);
    if (!seen && account?.email !== "demo@vitala-amanah.app") setTourOpen(true);
  }, [tourKey, profile, loading, error, tourSeen, account?.email]);

  function dismissTour() {
    if (tourKey) {
      try { localStorage.setItem(tourKey, "seen"); } catch {}
    }
    setTourOpen(false);
  }
  const load=useCallback(async(quiet = false)=>{ if (!quiet) setLoading(true); setError(""); const names=["assets","liabilities","policies","contacts","legacy_records","reminders","retirement_profiles"] as const;
    const result=await Promise.all([...names.map(n=>db.from(n).select("*").order("created_at" in {} ? "created_at":"id")),db.from("family_packs").select("*"),db.from("claims").select("*").is("deleted_at",null).order("created_at"),db.from("document_records").select("*").is("deleted_at",null).order("created_at"),db.from("professionals").select("*").is("deleted_at",null).order("created_at"),db.from("payment_records").select("*").order("created_at",{ascending:false}),db.from("privacy_preferences").select("*").maybeSingle()]);
    if(result.slice(0,10).some(item=>item.error)){setErrorTitle("We couldn’t load your workspace");setError("Try again to reconnect to your saved records.");setLoading(false);return;}
    setAssets((result[0].data||[]) as Asset[]);setLiabilities((result[1].data||[]) as Liability[]);setPolicies((result[2].data||[]) as Policy[]);setContacts((result[3].data||[]) as Contact[]);setLegacy((result[4].data||[]) as Legacy[]);setReminders((result[5].data||[]) as Reminder[]);setRetirementProfiles((result[6].data||[]) as RetirementProfile[]);setFamilyPacks((result[7].data||[]) as FamilyPackRecord[]);setClaims((result[8].data||[]) as Claim[]);setDocuments((result[9].data||[]) as DocumentRecord[]);setProfessionals((result[10].data||[]) as Professional[]);setPayments((result[11].data||[]) as Payment[]);setPrivacy((result[12].data||null) as Privacy|null);
    const {data:members}=await db.from("household_members").select("*").is("deleted_at",null).order("created_at");setFamilyMembers((members||[]) as FamilyMember[]);sessionStorage.removeItem("vitala-jwt-clock-retry");setLoading(false);
  },[db]);
  useEffect(()=>{void load();void db.auth.getUser().then(async({data})=>{
    if(!data.user){location.replace("/login");return}
    setAccount(data.user);
    const [{data:p,error:profileError},{data:admin}]=await Promise.all([db.from("profiles").select("*").eq("id",data.user.id).maybeSingle(),db.from("admin_roles").select("role").eq("user_id",data.user.id).maybeSingle()]);
    setIsAdmin(Boolean(admin));
    setLifetimePlan(admin?.lifetime_plan ?? null);
    if(profileError){setErrorTitle("We couldn’t load your workspace");setError("Try again to reconnect to your saved records.");return}
    if(!p?.onboarding_complete||!p.full_name?.trim()){location.replace("/onboarding");return}
    setProfile(p as Profile);
  })},[load,db]);
  async function save(table:string, values:Record<string,unknown>){if(!account){location.href="/login";return}const familyScoped=!['professionals','access_grants'].includes(table),scope=activeScope==="owner"?{}:{family_member_id:activeScope,household_id:profile?.household_id,visibility:'private'};const owned={...values,...(familyScoped?scope:{}),owner_id:account.id,is_demo:account.email==="demo@vitala-amanah.app"};const {error:e}=await db.from(table).insert(owned as never);if(e){setNotice(`Could not save: ${e.message}`);return} await db.from("audit_events").insert({action:"created",entity_type:table,details:{name:values.name||values.title||values.provider},owner_id:account.id,is_demo:owned.is_demo});setModal(null);setNotice("Saved securely to your family organiser.");await load()}
  async function update(table:string,id:string,values:Record<string,unknown>){if(!account)return;const {error:e}=await db.from(table).update(values).eq("id",id);if(e){setNotice(`Could not update: ${e.message}`);return}await db.from("audit_events").insert({action:"updated",entity_type:table,entity_id:id,details:{fields:Object.keys(values)},owner_id:account.id,is_demo:account.email==="demo@vitala-amanah.app"});setNotice("Changes saved.");await load(true)}
  async function remove(table:string,id:string){if(!confirm("Delete this record? This removes it from your organiser."))return;await db.from(table).delete().eq("id",id);setNotice("Record deleted.");await load()}
  const inScope=useCallback((record:unknown)=>{const member=(record as {family_member_id?:string|null}).family_member_id||null;return activeScope==="owner"?!member:member===activeScope},[activeScope]);
  const activeAssets=assets.filter(inScope),activeLiabilities=liabilities.filter(inScope),activePolicies=policies.filter(inScope),activeContacts=contacts.filter(inScope),activeLegacy=legacy.filter(inScope),activeReminders=reminders.filter(inScope),activeClaims=claims.filter(inScope),activeDocuments=documents.filter(inScope);
  const retirement=retirementProfiles.find(r=>(r.profile_scope||"owner")===activeScope)||null;
  const familyPack=familyPacks.find(r=>(r.profile_scope||"owner")===activeScope && (r as {owner_id?:string}).owner_id===account?.id)||null;
  const totals = {
    assets: activeAssets.reduce((sum, item) => sum + Number(item.value), 0),
    debts: activeLiabilities.reduce((sum, item) => sum + Number(item.balance), 0),
    coverage: activePolicies.filter(item => !inactivePolicy(item.status)).reduce((sum, item) => sum + Number(item.coverage), 0),
  };
  const packProgress=starterProgress(readableSections(familyPack?.sections));
  const reviews=upcomingReviews({policies:activePolicies,legacy:activeLegacy,pack:familyPack,contacts:activeContacts});
  const annualReviewData = { contacts: activeContacts, policies: activePolicies, documents: activeDocuments };
  const today = malaysiaDate();
  const annualCount = view === "home" ? annualReviewCount(annualReviewData) : 0;
  const liquidAssets = activeAssets.filter(item => item.liquidity?.trim().toLowerCase() === "liquid")
    .reduce((sum, item) => sum + Number(item.value), 0);
  const overviewItems: Deadline[] = view === "home" ? [
    ...reviews.map((item): Deadline => ({
      key: `review-${item.kind}-${item.key}`, title: item.label, date: item.date,
      view: item.kind === "policy" ? "protection" : item.kind === "nomination" ? "legacy" : "familyPack",
    })),
    ...activeReminders.filter(item => !item.completed).map((item): Deadline => ({
      key: `reminder-${item.id}`, title: item.title, date: item.due_date, view: "reminders",
    })),
    ...activeClaims.filter(item => item.follow_up_date && !closedClaim(item.status)).map((item): Deadline => ({
      key: `claim-${item.id}`, title: `Follow up on ${item.policy_name}`, date: item.follow_up_date!, view: "claims",
    })),
    ...activeDocuments.filter(item => item.expiry_date && !/^archived$/i.test(item.status)).map((item): Deadline => ({
      key: `document-${item.id}`, title: `Check expiry for ${item.name}`, date: item.expiry_date!, view: "documents",
    })),
  ] : [];
  const deadlines = overviewDeadlines(overviewItems, today);

  function overviewRecord(type: string, record: { id: string }, title: string, detail?: string, value?: string): OverviewRecord {
    return { id: record.id, title, detail, value, edit: () => setEditing({ type, id: record.id, values: { ...record } }) };
  }

  const recordedDate = (label: string, value?: string | null) => value && Number.isFinite(Date.parse(value + "T12:00:00+08:00"))
    ? `${label} ${date(value)}` : undefined;
  const overviewGroups: RecordGroup[] = view === "home" ? [
    { id: "assets", title: "Assets", view: "wealth", rows: activeAssets.map(item =>
      overviewRecord("asset", item, item.name, [item.category, item.liquidity].filter(Boolean).join(" · "), money(item.value))) },
    { id: "debts", title: "Debts", view: "wealth", rows: activeLiabilities.map(item =>
      overviewRecord("liability", item, item.name, [item.category, item.monthly_payment ? `${money(item.monthly_payment)} / month` : null].filter(Boolean).join(" · "), money(item.balance))) },
    { id: "cover", title: "Insurance and takaful", view: "protection", rows: activePolicies.map(item =>
      overviewRecord("policy", item, item.provider, [item.policy_type, item.status, recordedDate("Renews", item.renewal_date)].filter(Boolean).join(" · "), money(item.coverage))) },
    { id: "contacts", title: "Family contacts", view: "family", rows: activeContacts.map(item =>
      overviewRecord("contact", item, item.name, [item.relationship, item.role, item.emergency_access ? "Emergency contact" : null, item.phone || item.email].filter(Boolean).join(" · "))) },
    { id: "legacy", title: "Legacy and nominations", view: "legacy", rows: activeLegacy.map(item =>
      overviewRecord("legacy", item, item.title, [item.record_type, item.status, recordedDate("Review", item.review_date)].filter(Boolean).join(" · "))) },
    { id: "documents", title: "Document locations", view: "documents", rows: activeDocuments.map(item =>
      overviewRecord("document", item, item.name, [item.category, item.original_location?.trim() || "Location missing", recordedDate("Expires", item.expiry_date)].filter(Boolean).join(" · "))) },
    { id: "claims", title: "Claims", view: "claims", rows: activeClaims.map(item =>
      overviewRecord("claim", item, item.policy_name, [item.claim_type, item.status, recordedDate("Follow-up", item.follow_up_date)].filter(Boolean).join(" · "))) },
    { id: "reminders", title: "Reminders", view: "reminders", rows: activeReminders.map(item =>
      overviewRecord("reminder", item, item.title, [item.category, item.completed ? "Completed" : recordedDate("Due", item.due_date)].filter(Boolean).join(" · "))) },
    { id: "retirement", title: "Retirement", view: "retirement", rows: retirement ? [{
      id: retirement.id, title: `Target retirement age ${retirement.retirement_age}`,
      detail: `${money(retirement.monthly_spending)} monthly spending assumption`,
    }] : [] },
    ...(activeScope === "owner" ? [{ id: "professionals", title: "Professional contacts", view: "professionals" as const,
      rows: professionals.filter(item => !item.is_directory_demo).map(item =>
        overviewRecord("professional", item, item.name, [item.category, item.organisation].filter(Boolean).join(" · "))) }] : []),
  ] : [];
  async function confirmReview(table: string, id: string, values: Record<string, unknown>) {
    if (!account) throw new Error("Sign in to confirm a review.");
    const { data, error } = await db.from(table).update(values).eq("id", id).select("id").single();
    if (error || !data) throw error ?? new Error("The record is unavailable.");
    if (table === "contacts") setContacts(rows => rows.map(row => row.id === id ? { ...row, ...values } : row));
    if (table === "policies") setPolicies(rows => rows.map(row => row.id === id ? { ...row, ...values } : row));
    if (table === "document_records") setDocuments(rows => rows.map(row => row.id === id ? { ...row, ...values } : row));
    await db.from("audit_events").insert({
      action: "updated", entity_type: table, entity_id: id, details: { fields: Object.keys(values) },
    });
  }
  const navigateReview=(kind:Review["kind"])=>go(kind==="policy"?"protection":kind==="nomination"?"legacy":"familyPack");
  const demo=account?.email==="demo@vitala-amanah.app";
  const paid=profile?.plan==="pro"||profile?.plan==="family";
  const suggestions={
    emergency: activeContacts.filter(c=>c.owner_id===account?.id && c.emergency_access).slice(0,3)
      .map(c=>[c.name,c.relationship,c.phone||c.email].filter(Boolean).join(" · ")).join("\n"),
    documents: activeDocuments.filter(d=>(d as DocumentRecord & {owner_id?:string}).owner_id===account?.id && d.original_location).slice(0,4)
      .map(d=>[d.name,d.original_location].join(" · ")).join("\n"),
    protection: activePolicies.filter(p=>p.owner_id===account?.id).slice(0,4)
      .map(p=>[p.provider,p.policy_type,p.claims_contact].filter(Boolean).join(" · ")).join("\n"),
  };
  const score=(activeAssets.length?15:0)+(activeLiabilities.length?10:0)+(activePolicies.length?15:0)+(activeLegacy.some(l=>l.record_type.toLowerCase().includes("nomination")&&l.status!=="Needs review")?15:0)+(activeLegacy.some(l=>/hibah|will|wasiat|trust/i.test(l.record_type)&&l.status!=="Needs review")?15:0)+(activeContacts.some(c=>c.emergency_access)?10:0)+(packProgress>=75?10:0)+(retirement?10:0);
  const activeMember=familyMembers.find(m=>m.id===activeScope),activeName=activeMember?.display_name||profile?.full_name||account?.email?.split("@")[0]||"there";
  const familyManager=<FamilyMembers members={familyMembers} assets={assets} plan={profile?.plan||"free"} upgrade={()=>go("billing")} createHousehold={async name=>{const {data,error:e}=await db.rpc("create_family_household",{household_name:name});if(e){setNotice(`Could not create family workspace: ${e.message}`);return}setProfile(p=>p?{...p,household_id:data,account_type:"family"}:p);setNotice("Family workspace created.");await load()}} addMember={async data=>{if(!account||!profile?.household_id)return;const {error:e}=await db.from("household_members").insert({...data,household_id:profile.household_id,managed_by:account.id,role:"member",status:"active"});if(e){setNotice(e.message.includes("plan")?"Your current plan has reached its family-profile limit. Compare plans to add another person.":`Could not add family member: ${e.message}`);return}setNotice("Family member added. Choose them from the left menu to open their workspace.");await load()}} updateMember={async(id,data)=>{const {error:e}=await db.from("household_members").update(data).eq("id",id);if(e){setNotice(`Could not update access: ${e.message}`);return}setNotice("Family visibility updated.");await load()}} assignAsset={async(id,data)=>{const memberId=data.family_member_id as string|null|undefined;const member=familyMembers.find(m=>m.id===memberId);const payload={...data,household_id:(memberId||data.visibility==="household")?profile?.household_id:null};if(member?.user_id&&member.user_id!==account?.id){setNotice("A linked adult must manage their own private assets.");return}await update("assets",id,payload)}}/>;
  const tasks:DashboardTask[]=[
    {label:"Prepare your Family Pack",description:"Record who to call, where originals are kept and what to do first.",done:packProgress===100,view:"familyPack",goal:"family_continuity"},
    {label:"Record your assets",description:"Add what you own so you and your family know where to look.",done:activeAssets.length>0,view:"wealth",goal:"organise_assets"},
    {label:"Add a contact for emergencies",description:"Choose someone your family can reach in an emergency.",done:activeContacts.some(contact=>contact.emergency_access),view:"family"},
    {label:"Review insurance or takaful",description:"Record your policies so your family knows who to contact.",done:activePolicies.some(policy=>!inactivePolicy(policy.status)),view:"protection"},
    {label:"Review your nominations",description:"Record where your nomination instructions are kept and when you last reviewed them.",done:activeLegacy.some(item=>/nomination/i.test(item.record_type)&&item.status!=="Needs review"),view:"legacy"},
    {label:"Plan for retirement",description:"Review your retirement projection and the assumptions behind it.",done:Boolean(retirement),view:"retirement",goal:"retirement"},
  ];
  function go(v:View){
    const url=new URL(location.href);
    url.hash = "";
    if(v==="home") url.searchParams.delete("view");
    else url.searchParams.set("view",v);
    if(url.href!==location.href) history.pushState(null,"",url);
    setView(v);
    setNotice("");
    window.scrollTo(0,0);
  }
  return <>
    <WorkspaceShell view={view} navigate={go} accountEmail={account?.email} plan={profile?.plan} isAdmin={isAdmin}
      signOut={async()=>{await db.auth.signOut();location.assign("/login")}}
      workspaceSwitch={<HouseholdSwitcher members={familyMembers} value={activeScope} onChange={id=>{
        setActiveScope(id);go("home");setNotice(id==="owner"?"Showing your records.":`Showing ${familyMembers.find(m=>m.id===id)?.display_name}’s managed workspace.`)
      }}/>}>
      {notice&&<div className="toast" role="status">{notice}</div>}
      {error?<section className="panel workspace-load-error"><h1>{errorTitle}</h1><p>{error}</p><button className="primary" onClick={()=>load()}>Try again</button></section>:loading?<Loading/>:<>
        {view==="home"&&<><WorkspaceDashboard key={activeScope} name={activeName} plan={profile?.plan} totals={totals} packProgress={packProgress}
          score={score} reviewCount={deadlines.length + annualCount} tasks={tasks} goal={activeScope==="owner"?profile?.primary_goal:undefined}
          navigate={go} add={setModal} tour={() => setTourOpen(true)} groups={overviewGroups}
          liquidity={{ liquid: liquidAssets, other: totals.assets - liquidAssets }} deadlines={{ items: deadlines, today, annualCount }}
          annualReviews={<AnnualReview embedded data={annualReviewData} navigate={go} save={confirmReview} />}/>
          {account&&profile&&!demo&&<FoundingProOffer onClaim={applyTrial} onStatus={updateTrial}/>}</>}
        {view==="wealth"&&<Wealth assets={activeAssets} liabilities={activeLiabilities} totals={totals} add={setModal} edit={setEditing} remove={remove}/>}
        {view==="protection"&&<Protection policies={activePolicies} add={()=>setModal("policy")} edit={setEditing} remove={remove}/>}
        {view==="legacy"&&<LegacyView records={activeLegacy} add={()=>setModal("legacy")} edit={setEditing} remove={remove}/>}
        {view==="calculators"&&<CalculatorCentre/>}
        {view==="retirement"&&<RetirementPlanner profile={retirement} save={async(v)=>{if(retirement)await db.from("retirement_profiles").update(v).eq("id",retirement.id);else await save("retirement_profiles",{...v,profile_scope:activeScope});setNotice("Retirement assumptions updated.");await load()}} openReports={()=>go("reports")}/>}
        {view==="family"&&<><Family contacts={activeContacts} assets={activeAssets} policies={activePolicies} add={()=>setModal("contact")} edit={setEditing} remove={remove}/>
          {!demo&&<OwnerContinuity key={activeScope} scope={activeScope} sections={readableSections(familyPack?.sections)}
            billing={()=>go("billing")} preparePack={()=>go("familyPack")}/>}</>}
        {view==="familyPack"&&<FamilyPack key={activeScope} record={familyPack} scope={activeScope} demo={demo} suggestions={suggestions}
          billing={()=>go("billing")} save={async draft=>{
            if(!account)throw new Error("Sign in to save the Family Pack.");
            const scoped=activeScope==="owner"?{}:{family_member_id:activeScope,household_id:profile?.household_id,visibility:"private"};
            const payload={owner_id:account.id,profile_scope:activeScope,...scoped,sections:draft.sections,
              completed_sections:draft.completed_sections,status:starterProgress(readableSections(draft.sections))===100?"ready":"draft",
              ...(draft.last_reviewed_at?{last_reviewed_at:draft.last_reviewed_at}:{})};
            const {data,error}=await db.from("family_packs").upsert(payload as never,{onConflict:"owner_id,profile_scope"}).select("*").single();
            if(error)throw new Error("Your Family Pack could not be saved. Please try again.");
            setFamilyPacks(packs=>[...packs.filter(pack=>pack.id!==data.id),data]);
          }}/>}
        {view==="claims"&&<><ClaimsCentre records={activeClaims} save={save} update={update} remove={remove}/>
          {!demo&&<OwnerContinuity key={activeScope} scope={activeScope} sections={{}} billing={()=>go("billing")} tasksOnly/>}<OfficialServices/></>}
        {view==="documents"&&<Documents records={activeDocuments} save={save} update={update} remove={remove}/>}
        {view==="professionals"&&<Professionals records={professionals} save={save} update={update} remove={remove}/>}
        {view==="guide"&&<VitalaGuide embedded navigate={destination=>go(destination)} facts={{score,assets:activeAssets.length,liabilities:activeLiabilities.length,policies:activePolicies.length,trusted:activeContacts.filter(c=>c.emergency_access).length,legacy:activeLegacy.length,packProgress,retirementAge:retirement?.retirement_age}}/>}
        {view==="reports"&&<ReportsCentre key={activeScope} scope={activeScope} pack={readableSections(familyPack?.sections)} paid={paid}/>}
        {view==="reminders"&&<><AnnualReview key={activeScope} data={annualReviewData} navigate={go} save={confirmReview}/><ReviewDigest reviews={reviews} navigate={navigateReview} calendar={paid}/><Reminders records={activeReminders} add={()=>setModal("reminder")} edit={setEditing} toggle={async(r)=>{await db.from("reminders").update({completed:!r.completed}).eq("id",r.id);await load()}} remove={remove}/></>}
        {view==="billing"&&<>{account&&profile&&!demo&&<FoundingProOffer onClaim={applyTrial} onStatus={updateTrial}/>}<BillingPanel lifetimePlan={lifetimePlan} trialEnd={trialEnd} profile={{...profile,record_count:assets.length+liabilities.length+policies.length+contacts.length+legacy.length+documents.length}} payments={payments}/></>}
        {view==="settings"&&<><AppearanceSettings/><section className="panel"><h2>Workspace tour</h2><button type="button" className="secondary" onClick={() => setTourOpen(true)}>Replay tour</button></section>{familyManager}<PrivacyControls privacy={privacy} save={async data=>{if(!account)return;await db.from("privacy_preferences").upsert({...data,owner_id:account.id,updated_at:new Date().toISOString()});setNotice("Privacy preferences saved.");await load()}} request={async type=>{if(!account)return;const recovery=type==="deletion"?new Date(Date.now()+30*86400000).toISOString():null;await db.from("account_requests").insert({owner_id:account.id,request_type:type,recovery_until:recovery});if(type==="deletion")await db.from("privacy_preferences").upsert({owner_id:account.id,deletion_requested_at:new Date().toISOString(),deletion_cancel_until:recovery});if(type==="deletion_cancel")await db.from("privacy_preferences").upsert({owner_id:account.id,deletion_requested_at:null,deletion_cancel_until:null});setNotice(type==="export"?"Account export requested.":type==="deletion"?"Deletion requested. You have 30 days to cancel.":"Deletion request cancelled.");await load()}}/></>}
      </>}
    </WorkspaceShell>{tourOpen && <WorkspaceTour dismiss={dismissTour} openPack={() => { dismissTour(); go("familyPack"); }} />}{guideOpen&&<VitalaGuide facts={{score,assets:assets.length,liabilities:liabilities.length,policies:policies.length,trusted:contacts.filter(c=>c.emergency_access).length,legacy:legacy.length,packProgress,retirementAge:retirement?.retirement_age}} close={()=>setGuideOpen(false)}/>}<button className="guide-fab" onClick={()=>setGuideOpen(!guideOpen)} aria-expanded={guideOpen}>✧ Vitala Guide</button>{modal==="asset"?<PropertyModal close={()=>setModal(null)} save={save}/>:modal&&<RecordModal type={modal} close={()=>setModal(null)} save={save}/>} {editing && ((editing.type === "document" || editing.type === "claim" || editing.type === "professional")
      ? <OverviewOperationEditor type={editing.type} id={editing.id} values={editing.values} close={() => setEditing(null)} save={save} update={update} />
      : editing.type==="asset"?<PropertyModal initial={editing.values} close={()=>setEditing(null)} save={async(t,v)=>{await update(t,editing.id,v);setEditing(null)}}/>:<RecordModal type={editing.type} initial={editing.values} close={()=>setEditing(null)} save={async(t,v)=>{await update(t,editing.id,v);setEditing(null)}}/>)}</>
}

function Title({eyebrow,title,copy,action,label="Add record"}:{eyebrow:string;title:string;copy:string;action?:()=>void;label?:string}){return <div className="title-row"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{copy}</p></div>{action&&<button className="primary" onClick={action}>＋ {label}</button>}</div>}
function Loading(){return <div className="loading" role="status" aria-label="Loading your workspace"><div/><div/><div/></div>}
function Metric({label,value,note}:{label:string;value:string;note:string}){return <section className="metric"><small>{label}</small><strong>{value}</strong><span>{note}</span></section>}
function Wealth({assets,liabilities,totals,add,edit,remove}:{assets:Asset[];liabilities:Liability[];totals:{assets:number;debts:number};add:(s:string)=>void;edit:(e:Editing)=>void;remove:(t:string,id:string)=>void}){const [query,setQuery]=useState(""),[kind,setKind]=useState("all"),[sort,setSort]=useState("value-desc");const matches=(name:string,category:string)=>`${name} ${category}`.toLowerCase().includes(query.toLowerCase()),sortedAssets=assets.filter(a=>(kind==="all"||kind==="assets")&&matches(a.name,a.category)).sort((a,b)=>sort==="value-asc"?a.value-b.value:sort==="name"?a.name.localeCompare(b.name):b.value-a.value),shownLiabilities=liabilities.filter(l=>(kind==="all"||kind==="liabilities")&&matches(l.name,l.category));const properties=sortedAssets.filter(a=>a.category?.toLowerCase()==="property");return <><Title eyebrow="MY WEALTH" title="Everything you own and owe" copy="Keep a current, practical record without storing full account numbers." action={()=>add("asset")}/><div className="record-tools"><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search wealth records…" aria-label="Search wealth records"/><select value={kind} onChange={e=>setKind(e.target.value)} aria-label="Filter wealth records"><option value="all">Assets and liabilities</option><option value="assets">Assets only</option><option value="liabilities">Liabilities only</option></select><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Sort wealth records"><option value="value-desc">Highest value</option><option value="value-asc">Lowest value</option><option value="name">Name</option></select></div><div className="metrics"><Metric label="Assets" value={money(totals.assets)} note={`${assets.length} records`}/><Metric label="Liabilities" value={money(totals.debts)} note={`${liabilities.length} records`}/><Metric label="Net worth" value={money(totals.assets-totals.debts)} note="Current estimate"/></div>{properties.map(a=><PropertyCard key={a.id} asset={a} edit={()=>edit({type:"asset",id:a.id,values:a as unknown as Record<string,unknown>})} remove={()=>remove("assets",a.id)}/>)}{kind!=="liabilities"&&<RecordSection title="Other assets" action={()=>add("asset")} rows={sortedAssets.filter(a=>!properties.includes(a)).map(a=>({id:a.id,title:a.name,meta:`${a.category} · ${a.liquidity||"Not classified"}`,value:money(a.value)}))} edit={id=>{const a=assets.find(x=>x.id===id)!;edit({type:"asset",id,values:a as unknown as Record<string,unknown>})}} remove={id=>remove("assets",id)}/>} {kind!=="assets"&&<RecordSection title="Liabilities" action={()=>add("liability")} rows={shownLiabilities.map(a=>({id:a.id,title:a.name,meta:`${a.category} · ${a.lender||"No lender"}`,value:money(a.balance)}))} edit={id=>{const l=liabilities.find(x=>x.id===id)!;edit({type:"liability",id,values:l as unknown as Record<string,unknown>})}} remove={id=>remove("liabilities",id)}/>}</>}
function PropertyCard({asset:a,edit,remove}:{asset:Asset;edit:()=>void;remove:()=>void}){const valid=a.tenancy_end&&new Date(a.tenancy_end+"T23:59:59")>=new Date();return <section className="panel property-card"><div className="panel-head"><div><span className="eyebrow">PROPERTY DETAILS</span><h2>{a.name}</h2><p>{[a.property_type,a.address,a.state].filter(Boolean).join(" · ")||"Location not recorded"}</p></div><strong>{money(a.value)}</strong></div><div className="property-grid"><div><small>Use</small><b>{a.occupancy||"Not recorded"}</b></div><div><small>Ownership</small><b>{a.ownership_percentage||100}%{a.joint_owner?` with ${a.joint_owner}`:""}</b></div><div><small>Monthly rent</small><b>{money(Number(a.rental_income||0))}</b></div><div><small>Rental managed by</small><b>{a.rental_manager||"Self-managed / not recorded"}</b><span>{a.rental_manager_contact}</span></div><div><small>Tenancy validity</small><b className={valid?"positive":"negative"}>{valid?`Valid until ${date(a.tenancy_end||null)}`:"Expired or not recorded"}</b><span>{a.tenancy_agreement_name||"No agreement metadata"}</span></div><div><small>Loan bank</small><b>{a.loan_provider||"No loan recorded"}</b></div><div><small>Outstanding loan</small><b>{money(Number(a.outstanding_loan||0))}</b></div><div><small>Monthly bank payment</small><b>{money(Number(a.monthly_instalment||0))}</b></div><div><small>Interest / maturity</small><b>{a.interest_rate?`${a.interest_rate}%`:"—"} · {date(a.loan_maturity||null)}</b></div><div><small>Title / tenure</small><b>{a.title_number||"Masked / not recorded"} · {a.tenure||"—"}</b></div></div><div className="property-actions"><button className="secondary" onClick={edit}>Edit details</button><button className="delete-text" onClick={remove}>Delete property</button></div><p className="disclaimer">Document name and validity metadata only. Sensitive uploads remain disabled until encryption passes security review.</p></section>}
function Protection({policies,add,edit,remove}:{policies:Policy[];add:()=>void;edit:(e:Editing)=>void;remove:(t:string,id:string)=>void}){const [query,setQuery]=useState(""),[status,setStatus]=useState("all");const shown=policies.filter(p=>(status==="all"||p.status===status)&&`${p.provider} ${p.policy_type} ${p.masked_number||""}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>(a.renewal_date||"9999").localeCompare(b.renewal_date||"9999"));return <><Title eyebrow="PROTECTION" title="Insurance & takaful" copy="Record coverage facts, renewals and the person your family should call." action={add} label="Add policy"/><FilterBar query={query} setQuery={setQuery} value={status} setValue={setStatus} options={["all",...new Set(policies.map(p=>p.status))]}/><RecordSection title="Policy register" action={add} rows={shown.map(p=>({id:p.id,title:`${p.provider} · ${p.policy_type}`,meta:`${p.masked_number||"Number not recorded"} · Renews ${date(p.renewal_date)}`,value:money(p.coverage)}))} edit={id=>{const p=policies.find(x=>x.id===id)!;edit({type:"policy",id,values:p as unknown as Record<string,unknown>})}} remove={id=>remove("policies",id)}/><p className="disclaimer">Coverage summaries are based only on information you enter and are not a recommendation or assessment of adequacy.</p></>}
function LegacyView({records,add,edit,remove}:{records:Legacy[];add:()=>void;edit:(e:Editing)=>void;remove:(t:string,id:string)=>void}){const [query,setQuery]=useState(""),[status,setStatus]=useState("all");const shown=records.filter(r=>(status==="all"||r.status===status)&&`${r.title} ${r.record_type} ${r.professional||""}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>(a.review_date||"9999").localeCompare(b.review_date||"9999"));return <><Title eyebrow="LEGACY" title="Hibah, nominations & documents" copy="Keep each concept separate and know what still needs professional review." action={add}/><FilterBar query={query} setQuery={setQuery} value={status} setValue={setStatus} options={["all",...new Set(records.map(r=>r.status))]}/><RecordSection title="Legacy register" action={add} rows={shown.map(r=>({id:r.id,title:r.title,meta:`${r.record_type} · ${r.status} · Review ${date(r.review_date)}`,value:r.professional||"No professional"}))} edit={id=>{const r=records.find(x=>x.id===id)!;edit({type:"legacy",id,values:r as unknown as Record<string,unknown>})}} remove={id=>remove("legacy_records",id)}/><p className="disclaimer">A recorded document or nomination is not confirmation of legal validity or beneficial ownership.</p></>}
function FilterBar({query,setQuery,value,setValue,options}:{query:string;setQuery:(v:string)=>void;value:string;setValue:(v:string)=>void;options:string[]}){return <div className="record-tools"><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search records…" aria-label="Search records"/><select value={value} onChange={e=>setValue(e.target.value)} aria-label="Filter records">{options.map(o=><option key={o} value={o}>{o==="all"?"All statuses":o}</option>)}</select></div>}
function RecordSection({title,rows,action,edit,remove}:{title:string;rows:{id:string;title:string;meta:string;value:string}[];action:()=>void;edit?:(id:string)=>void;remove:(id:string)=>void}){return <section className="panel records"><div className="panel-head"><h2>{title}</h2><button className="secondary" onClick={action}>＋ Add</button></div>{rows.length?rows.map(r=><article className="record" key={r.id}><span className="record-icon">◆</span><div><b>{r.title}</b><small>{r.meta}</small></div><strong>{r.value}</strong>{edit&&<button className="secondary" onClick={()=>edit(r.id)}>Edit</button>}<button className="delete" onClick={()=>remove(r.id)} aria-label={`Delete ${r.title}`}>×</button></article>):<div className="empty"><b>No records yet</b><span>Add the first one to make this section useful.</span><button className="primary" onClick={action}>Add record</button></div>}</section>}
function Family({contacts,assets,policies,add,edit,remove}:{contacts:Contact[];assets:Asset[];policies:Policy[];add:()=>void;edit:(e:Editing)=>void;remove:(t:string,id:string)=>void}){const [query,setQuery]=useState("");const shown=contacts.filter(c=>`${c.name} ${c.relationship} ${c.role}`.toLowerCase().includes(query.toLowerCase())),shared=contacts.filter(c=>c.emergency_access);return <><Title eyebrow="FAMILY" title="People & emergency pack" copy="Pre-authorise exactly what a trusted person may see—never your whole vault." action={add} label="Add contact"/><div className="record-tools"><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search people…" aria-label="Search people"/></div><div className="two-col"><section className="panel"><div className="panel-head"><h2>Trusted people</h2></div>{shown.map(c=><article className="record" key={c.id}><span className="avatar small">{c.name.split(" ").map(x=>x[0]).join("").slice(0,2)}</span><div><b>{c.name}</b><small>{c.relationship} · {c.role}</small></div>{c.emergency_access&&<span className="pill">Pack access</span>}<button className="secondary" onClick={()=>edit({type:"contact",id:c.id,values:c as unknown as Record<string,unknown>})}>Edit</button><button className="delete" onClick={()=>remove("contacts",c.id)}>×</button></article>)}</section><section className="pack"><span className="eyebrow light">RECIPIENT PREVIEW</span><h2>Family Emergency Pack</h2><p>Prepared for {shared[0]?.name||"no recipient yet"}</p><hr/><b>Included</b><ul><li>{contacts.length} trusted contact{contacts.length!==1?"s":""}</li><li>{policies.length} policy summary</li><li>Redacted summary of {assets.length} assets</li></ul><b>Always excluded</b><p>Passwords, PINs, full account numbers and source documents.</p><button className="champagne" onClick={()=>window.print()}>Print safe preview</button></section></div></>}
function Reminders({records,add,edit,toggle,remove}:{records:Reminder[];add:()=>void;edit:(e:Editing)=>void;toggle:(r:Reminder)=>void;remove:(t:string,id:string)=>void}){const [query,setQuery]=useState(""),[status,setStatus]=useState("all");const shown=records.filter(r=>(status==="all"||(status==="complete")===r.completed)&&`${r.title} ${r.category}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>a.due_date.localeCompare(b.due_date));return <><Title eyebrow="REMINDERS" title="Nothing important slips through" copy="Track renewals, expiries and regular family plan reviews." action={add}/><FilterBar query={query} setQuery={setQuery} value={status} setValue={setStatus} options={["all","upcoming","complete"]}/><section className="panel records">{shown.map(r=><article className="record" key={r.id}><button className={r.completed?"check checked":"check"} onClick={()=>toggle(r)} aria-label="Toggle complete">✓</button><div><b>{r.title}</b><small>{r.category} · {date(r.due_date)}</small></div><span className={r.completed?"pill":"pill amber"}>{r.completed?"Complete":"Upcoming"}</span><button className="secondary" onClick={()=>edit({type:"reminder",id:r.id,values:r as unknown as Record<string,unknown>})}>Edit</button><button className="delete" onClick={()=>remove("reminders",r.id)}>×</button></article>)}</section></>}
function RecordModal({type,close,save,initial}:{type:string;close:()=>void;save:(t:string,v:Record<string,unknown>)=>void;initial?:Record<string,unknown>}){
  const configs:Record<string,{table:string;title:string;fields:[string,string,string?][]}>={asset:{table:"assets",title:"an asset",fields:[["name","Asset name"],["category","Category"],["value","Estimated value (RM)","number"],["institution","Institution / provider"]]},liability:{table:"liabilities",title:"a liability",fields:[["name","Liability name"],["category","Category"],["balance","Outstanding balance (RM)","number"],["lender","Lender"],["monthly_payment","Monthly payment (RM)","number"]]},policy:{table:"policies",title:"a policy",fields:[["provider","Insurer / takaful operator"],["policy_type","Policy type"],["masked_number","Masked number"],["coverage","Coverage amount (RM)","number"],["premium","Premium / contribution (RM)","number"],["renewal_date","Renewal date","date"],["status","Status"],["claims_contact","Claims contact"]]},contact:{table:"contacts",title:"a trusted person",fields:[["name","Full name"],["relationship","Relationship"],["role","Role"],["phone","Mobile number"],["email","Email","email"]]},legacy:{table:"legacy_records",title:"a legacy record",fields:[["title","Record title"],["record_type","Type"],["status","Status"],["professional","Professional / provider"],["review_date","Review date","date"],["notes","Notes"]]},reminder:{table:"reminders",title:"a reminder",fields:[["title","Reminder"],["category","Category"],["due_date","Due date","date"]]}};
  const choices:Record<string,string[]>={"asset.category":["Cash","Bank account","Investment","Retirement","Business","Vehicle","Jewellery / valuables","Digital asset"],"liability.category":["Mortgage","Personal loan","Vehicle financing","Credit card","Business financing","Education loan","Tax liability"],"policy.policy_type":["Family takaful","Life insurance","Medical card","Critical illness","Personal accident","General insurance","Mortgage protection"],"policy.status":["Active","Pending","Lapsed","Cancelled","Matured","Needs review"],"contact.relationship":["Spouse","Partner","Child","Parent","Sibling","Relative","Friend","Professional"],"contact.role":["Emergency contact","Trusted contact","Nominee","Beneficiary","Executor / wasi","Trustee","Guardian","Claims contact"],"legacy.record_type":["Nomination","Hibah","Will / wasiat","Trust","Guardianship","Power of attorney","Business succession"],"legacy.status":["Not started","Draft","Recorded","Professional review","Needs review","Completed"],"reminder.category":["Annual review","Policy renewal","Document expiry","Nomination review","Payment","Family Pack review","Professional follow-up"]};
  const c=configs[type];function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const data:Record<string,unknown>=Object.fromEntries(new FormData(e.currentTarget));c.fields.forEach(([n,,t])=>{if(t==="number")data[n]=Number(data[n])});if(type==="contact"&&!initial)data.emergency_access=true;save(c.table,data)}
  return <div className="modal-wrap" role="dialog" aria-modal="true"><form className="modal" onSubmit={submit}><div className="panel-head"><div><span className="eyebrow">{initial?"EDIT RECORD":"NEW RECORD"}</span><h2>{initial?"Edit":"Add"} {c.title}</h2></div><button type="button" className="close" onClick={close}>×</button></div>{c.fields.map(([n,l,t])=>choices[`${type}.${n}`]?<SelectField key={n} name={n} label={l} options={choices[`${type}.${n}`]} initial={String(initial?.[n]??"")} required/>:<label key={n}>{l}<input name={n} type={t||"text"} defaultValue={String(initial?.[n]??"")} required={!n.includes("professional")&&!n.includes("masked")&&!n.includes("contact")&&!n.includes("institution")&&!n.includes("notes")} min={t==="number"?0:undefined}/></label>)}<div className="modal-actions"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" type="submit">{initial?"Save changes":"Save record"}</button></div></form></div>
}
