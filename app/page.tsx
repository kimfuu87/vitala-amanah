import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, ClipboardCheck, FileCheck2, FolderHeart, Landmark, ShieldCheck, Users } from "lucide-react";
import { billingOffers } from "@/lib/billing/plans";
import { PublicFoundingProOffer } from "./app/founding-pro-offer";
import { ThemeSwitch } from "./appearance";
import { Brand } from "./brand";
import { PricingPreview } from "./pricing-preview";

export const dynamic = "force-dynamic";

const features = [
  { icon: Landmark, title: "Know where everything is", text: "Organise assets, debts, policies and key contacts. Record where the originals are kept." },
  { icon: FolderHeart, title: "Prepare a Family Pack", text: "Put the first calls, document locations and practical instructions together in one pack." },
  { icon: Users, title: "Share with the right people", text: "Choose which sections each trusted person can open, and revoke access when you need to." },
];

const faqs = [
  ["What can I put in a Family Pack?", "Add the people to call, where originals are kept, and any first steps you want your family to follow. You can download it as a PDF."],
  ["Can my family see all my records?", "Family plan invitations open only the sections you choose. You can check when a recipient opened a pack, set an expiry and revoke access."],
  ["Can I upload original documents?", "The organiser records where originals are kept. Sensitive document uploads remain disabled."],
  ["What happens if I downgrade?", "Your saved records remain available. You can download your Family Pack on Free. Sharing and paid features follow the current plan."],
  ["Can I use this instead of a will?", "Vitala Amanah helps you organise information and prepare for a conversation with a qualified professional. Legal documents and advice come from those professionals."],
];

export default function PublicHome() {
  return <main className="public-site marketing">
    <header className="marketing-nav">
      <div className="marketing-nav-inner"><Brand />
        <nav aria-label="Main navigation"><a href="#features">How it works</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a></nav>
        <div className="marketing-actions"><ThemeSwitch /><Link className="text-link" href="/login">Sign in</Link>
          <Link className="public-primary nav-signup" href="/login?mode=signup">Start free</Link></div>
      </div>
    </header>
    <section className="marketing-hero marketing-section" aria-labelledby="marketing-title">
      <div className="marketing-copy">
        <span className="marketing-kicker"><span aria-hidden="true" /> A family organiser built for Malaysia</span>
        <h1 id="marketing-title">Get organised.<br /><em>Make it easier for family.</em></h1>
        <p>Keep your wealth records, protection details and family instructions in one place, so the people you trust know where to start.</p>
        <div className="marketing-cta"><Link className="public-primary" href="/login?mode=signup">Start free <ArrowRight size={18} aria-hidden="true" /></Link>
          <Link className="public-secondary" href="/demo">Explore the demo <ArrowUpRight size={17} aria-hidden="true" /></Link></div>
        <div className="marketing-reassurance"><Check size={16} aria-hidden="true" />No card to get started <span aria-hidden="true">·</span> Free Family Pack PDF</div>
      </div>
      <div className="marketing-art" aria-label="Sample Family Pack showing two of three essentials ready">
        <div className="marketing-art-pattern" aria-hidden="true" />
        <div className="marketing-art-card" aria-hidden="true">
          <div className="art-card-top"><span><FolderHeart size={23} strokeWidth={1.75} /></span><div><b>Your Family Pack</b><small>Three essentials to prepare</small></div></div>
          <div className="art-progress"><strong>2 of 3</strong><span>ready</span></div>
          <div className="art-track"><span /></div>
          <div className="art-list"><span><Check size={15} /></span> Who to call first</div>
          <div className="art-list"><span><Check size={15} /></span> Where to find originals</div>
          <div className="art-list art-pending"><span /><span>First things to do</span></div>
          <div className="art-card-bottom"><ShieldCheck size={18} /> <span>You choose what to share</span></div>
        </div>
      </div>
    </section>
    <PublicFoundingProOffer />
    <section id="features" className="marketing-section marketing-features">
      <div className="marketing-heading"><div><h2>Ready for everyday life<br /> and the unexpected</h2>
        <p>Build your plan as you go, then share the essentials with family.</p></div></div>
      <div className="marketing-feature-grid">{features.map(({icon: Icon,title,text}) => <article key={title}>
        <span className="feature-icon"><Icon size={24} strokeWidth={1.7} aria-hidden="true" /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>
    <section className="marketing-section marketing-safety" id="security">
      <div><h2>Share only what’s needed.</h2><p>Your own records stay in your workspace. Family invitations are tied to the recipient’s email, and you can review access or revoke it at any time.</p></div>
      <ul><li><ShieldCheck size={20} aria-hidden="true" /> Email-verified recipient access</li>
        <li><FileCheck2 size={20} aria-hidden="true" /> Preview the sections you share</li>
        <li><ClipboardCheck size={20} aria-hidden="true" /> See when a pack was opened</li></ul>
    </section>
    <PricingPreview offers={billingOffers()} />
    <section id="faq" className="marketing-section marketing-faq">
      <div><h2>Frequently asked<br />questions</h2><p>About your pack, privacy and access.</p></div>
      <div>{faqs.map(([question,answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>
    <footer className="marketing-footer">
      <div className="marketing-footer-inner"><div><Brand /><p>Your family organiser for wealth, protection and practical plans.</p></div>
        <nav aria-label="Footer navigation"><Link href="/demo">Explore demo</Link><a href="#pricing">Pricing</a><a href="#security">Privacy and access</a>
          <a href="mailto:hello@vitala-amanah.app">Contact</a></nav><small>© {new Date().getFullYear()} Vitala Amanah.</small></div>
    </footer>
  </main>;
}
